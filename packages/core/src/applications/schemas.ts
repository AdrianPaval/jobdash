import { z } from "zod";
import { MAX_APPLICATIONS } from "./limits";

const id = z.string().min(1).max(64);

export const applicationIdSchema = z.object({ id });

export const saveJobSchema = z.object({
  jobId: z.number().int().positive(),
  /** What `unsave` gave back: puts the job where it was, as if it had never left. */
  undo: z.object({ sortOrder: z.number().int().positive(), savedAt: z.date() }).optional(),
});
export type SaveJob = z.infer<typeof saveJobSchema>;

export const newOrderSchema = z.object({ ids: z.array(id).min(1).max(MAX_APPLICATIONS) });
