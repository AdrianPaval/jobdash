import { z } from "zod";

const varsSchema = z.object({
  APP_ENV: z.enum(["local", "preview", "production"]),
  APP_URL: z.url(),
});

/** The Worker's bindings, with the plain variables checked. */
export const parseEnv = (env: Env) => ({ ...env, ...varsSchema.parse(env) });

/** A provider without its key fails its own checks only. */
const providerKeysSchema = z.object({
  ANTHROPIC_API_KEY: z.string().default(""),
  OPENAI_API_KEY: z.string().default(""),
});
const gatewaySchema = z.object({
  /** `https://gateway.ai.cloudflare.com/v1/<account>/<gateway>` */
  AI_GATEWAY_URL: z.url({ protocol: /^https$/, hostname: /^gateway\.ai\.cloudflare\.com$/ }),
  AI_GATEWAY_TOKEN: z.string().min(1),
});

/** What the AI check needs. Only preview has these. */
export const parseAiSecrets = (env: Env, route: "gateway" | "direct") => ({
  ...providerKeysSchema.parse(env),
  gateway: route === "gateway" ? gatewaySchema.parse(env) : null,
});

export type AiSecrets = ReturnType<typeof parseAiSecrets>;
