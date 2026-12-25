import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { z } from "zod";

const varsSchema = z.object({
  APP_ENV: z.enum(["local", "preview", "production"]),
});

/** This request's bindings, with the plain variables checked. */
export function getEnv() {
  const { env } = getCloudflareContext();
  return { ...env, ...varsSchema.parse(env) };
}
