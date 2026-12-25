import { z } from "zod";

/** What `web` sends when it starts the ingest Workflow. More kinds arrive with their features. */
export const ingestPayloadSchema = z.object({ kind: z.literal("run") });

export type IngestPayload = z.infer<typeof ingestPayloadSchema>;
