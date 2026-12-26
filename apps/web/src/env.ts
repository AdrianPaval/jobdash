import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { z } from "zod";

const shared = { BETTER_AUTH_SECRET: z.string().min(32) };
const varsSchema = z.discriminatedUnion("APP_ENV", [
  z.object({ ...shared, APP_ENV: z.literal("local") }),
  z.object({ ...shared, APP_ENV: z.literal("preview"), PREVIEW_HOSTS: z.string().min(1) }),
  z.object({ ...shared, APP_ENV: z.literal("production"), APP_URL: z.url() }),
]);

/** The variables and secrets, checked. */
export function getVars() {
  return varsSchema.parse(getCloudflareContext().env);
}

/** This request's bindings, with the plain variables checked. */
export function getEnv() {
  return { ...getCloudflareContext().env, ...getVars() };
}
