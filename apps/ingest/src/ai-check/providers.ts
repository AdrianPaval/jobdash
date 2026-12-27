import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import type { AiSecrets } from "../env";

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

export function createProviders({ ANTHROPIC_API_KEY, OPENAI_API_KEY, gateway }: AiSecrets) {
  const through = gateway
    ? { fetch: viaGateway(gateway.AI_GATEWAY_URL, gateway.AI_GATEWAY_TOKEN) }
    : {};
  return {
    anthropic: createAnthropic({ apiKey: ANTHROPIC_API_KEY, ...through }),
    openai: createOpenAI({ apiKey: OPENAI_API_KEY, ...through }),
  };
}

export type Providers = ReturnType<typeof createProviders>;
