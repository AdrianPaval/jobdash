import { z } from "zod";

/** What starts the ingest Workflow. More kinds arrive with their features. */
export const ingestPayloadSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("run"), trigger: z.enum(["cron", "manual"]).default("manual") }),
  /** Every purge that the owner has asked for and that isn't done yet (ADR 0019). */
  z.object({ kind: z.literal("purge") }),
  /** One small real batch per provider, by hand: `pnpm check:ai`. Refused in production. */
  z.object({
    kind: z.literal("ai-check"),
    route: z.enum(["gateway", "direct"]),
    providers: z.array(z.enum(["anthropic", "openai"])).min(1),
  }),
]);

export type IngestPayload = z.infer<typeof ingestPayloadSchema>;
