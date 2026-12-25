import { z } from "zod";

const varsSchema = z.object({ APP_ENV: z.enum(["local", "preview", "production"]) });

/** The Worker's bindings, with the plain variables checked. */
export const parseEnv = (env: Env) => ({ ...env, ...varsSchema.parse(env) });
