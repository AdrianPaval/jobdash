import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { z } from "zod";

const secretsSchema = z.object({
  /** A provider without its key fails its own checks only. */
  ANTHROPIC_API_KEY: z.string().default(""),
  OPENAI_API_KEY: z.string().default(""),
  /** `https://gateway.ai.cloudflare.com/v1/<account>/<gateway>` */
  AI_GATEWAY_URL: z.url({ protocol: /^https$/, hostname: /^gateway\.ai\.cloudflare\.com$/ }),
  AI_GATEWAY_TOKEN: z.string().min(1),
});

/**
 * Sends the providers' own requests through AI Gateway. It works in `fetch` and not in `baseURL`,
 * because the SDK reads Anthropic's batch results from an absolute address, and drops the key when
 * that isn't on the base URL's host.
 */
function viaGateway(gatewayUrl: string, token: string): typeof fetch {
  const routes = [
    ["https://api.anthropic.com/", `${gatewayUrl}/anthropic/`],
    ["https://api.openai.com/v1/", `${gatewayUrl}/openai/`],
  ] as const;
  return (input, init) => {
    const request = new Request(input, init);
    const route = routes.find(([from]) => request.url.startsWith(from));
    if (!route) throw new Error("An AI call to an unknown host");
    const [from, to] = route;
    const headers = new Headers(request.headers);
    headers.set("cf-aig-authorization", `Bearer ${token}`);
    return fetch(new Request(request.url.replace(from, to), request), { headers });
  };
}

export function createProviders(env: Env, route: "gateway" | "direct") {
  const secrets = secretsSchema.parse(env);
  const through =
    route === "gateway"
      ? { fetch: viaGateway(secrets.AI_GATEWAY_URL, secrets.AI_GATEWAY_TOKEN) }
      : {};
  return {
    anthropic: createAnthropic({ apiKey: secrets.ANTHROPIC_API_KEY, ...through }),
    openai: createOpenAI({ apiKey: secrets.OPENAI_API_KEY, ...through }),
  };
}

export type Providers = ReturnType<typeof createProviders>;
