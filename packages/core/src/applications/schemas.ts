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

/** A calendar day that exists. Whether it has come yet is for `core` to say. */
const day = z.iso.date().refine((value) => value >= "2000-01-01");

export const markSentSchema = z.object({
  /** A saved job, or one of ours from Search, saved or not. */
  target: z.union([z.object({ id }), z.object({ jobId: z.number().int().positive() })]),
  /** Null is "No CV recorded". */
  cvId: id.nullable(),
  sentOn: day,
});
export type MarkSent = z.infer<typeof markSentSchema>;

export const newOrderSchema = z.object({ ids: z.array(id).min(1).max(MAX_APPLICATIONS) });
