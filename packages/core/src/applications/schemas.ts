import { SENT_STATUSES } from "@jobdash/db/schema/application";
import { z } from "zod";
import {
  EXTERNAL_JOB_LIMITS,
  MAX_APPLICATIONS,
  MAX_MOVES,
  MAX_NEXT_STEP,
  MAX_NOTES,
} from "./limits";

const id = z.string().min(1).max(64);

export const applicationIdSchema = z.object({ id });

/** `isAsked`: the user has agreed that its notes and next step go too. */
export const removeJobSchema = z.object({ id, isAsked: z.boolean().optional() });
export type RemoveJob = z.infer<typeof removeJobSchema>;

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

/** A job that isn't one of ours, as the user describes it. */
const externalJob = z.object({
  title: z.string().trim().min(1).max(EXTERNAL_JOB_LIMITS.title),
  company: z.string().trim().min(1).max(EXTERNAL_JOB_LIMITS.company),
  url: z
    .url({ protocol: /^https?$/ })
    .max(EXTERNAL_JOB_LIMITS.url)
    .nullable(),
});
export type ExternalJob = z.infer<typeof externalJob>;

export const newExternalSchema = externalJob.extend({
  /** How it was sent. Null saves it in Apply next. */
  sent: markSentSchema.omit({ target: true }).nullable(),
});
export type NewExternal = z.infer<typeof newExternalSchema>;

export const externalChangesSchema = externalJob.extend({ id });
export type ExternalChanges = z.infer<typeof externalChangesSchema>;

export const newOrderSchema = z.object({ ids: z.array(id).min(1).max(MAX_APPLICATIONS) });

/** The history as the user saw it. Nothing is written if it isn't that any more. */
const seen = z
  .array(z.object({ status: z.enum(SENT_STATUSES), on: day }))
  .min(1)
  .max(MAX_MOVES);
const nextStep = z.object({
  on: day,
  label: z
    .string()
    .trim()
    .max(MAX_NEXT_STEP)
    .transform((text) => text || null)
    .nullable(),
});
export type NextStep = z.infer<typeof nextStep>;

/** `on` is the user's own day. */
export const moveSchema = z.object({ id, seen, to: z.enum(SENT_STATUSES), on: day });
export type MoveOn = z.infer<typeof moveSchema>;

export const undoMoveSchema = z.object({ id, eventId: id, cleared: nextStep.nullable() });
export type UndoMove = z.infer<typeof undoMoveSchema>;

/** A day for each move that stays, from the first on. */
export const editHistorySchema = z.object({ id, seen, days: z.array(day).min(1).max(MAX_MOVES) });
export type EditHistory = z.infer<typeof editHistorySchema>;

export const nextStepSchema = z.object({ id, nextStep: nextStep.nullable() });
export type ChangeNextStep = z.infer<typeof nextStepSchema>;

export const notesSchema = z.object({ id, notes: z.string().max(MAX_NOTES) });
export type ChangeNotes = z.infer<typeof notesSchema>;

/** Null is "No CV recorded". */
export const sentCvSchema = z.object({ id, cvId: id.nullable() });
export type ChangeSentCv = z.infer<typeof sentCvSchema>;

export const listSchema = z.object({ view: z.enum(["active", "finished"]) });
export type ListView = z.infer<typeof listSchema>["view"];
