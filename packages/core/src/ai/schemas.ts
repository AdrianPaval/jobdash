import { z } from "zod";

/** The most that any limit can be set to, in US dollars. It catches a typing error. */
export const MAX_AI_CAP = 100;

const dollars = z.number().min(0).max(MAX_AI_CAP).multipleOf(0.01);

/** Every limit on what AI may spend, in US dollars (ADR 0007, 0017 and 0021). */
export const aiCapsSchema = z.object({
  /** Everything together, per calendar month. */
  globalMonth: dollars,
  /** Reading the skills of job postings, per day. */
  extractionDay: dollars,
  guestDay: dollars,
  /** Over the last 30 days, as for members. */
  guestMonth: dollars,
  memberDay: dollars,
  memberMonth: dollars,
  /** All guests together, per calendar month. */
  guestPool: dollars,
});
export type AiCaps = z.infer<typeof aiCapsSchema>;
