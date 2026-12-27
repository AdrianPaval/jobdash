import { KNOWN_ATS } from "@jobdash/core";
import { z } from "zod";

/** One line of the company list: a company whose own job board we read (ADR 0019). */
export const companySchema = z.strictObject({
  /** The applicant tracking system that hosts the board. */
  ats: z.enum(KNOWN_ATS.map(({ key }) => key)),
  /** The company's name in the board's address. */
  slug: z.string().regex(/^[\w.-]+$/),
  /** As we show it. */
  name: z.string().trim().min(1),
  /** Lever only: its customers in the EU are on a host of their own. */
  hostRegion: z.literal("eu").optional(),
  /** Its website. No fixture may contain it, nor the name (`pnpm check:fixtures`). */
  domain: z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/),
  addedAt: z.iso.date(),
});
export type Company = z.infer<typeof companySchema>;

/** The key of the board's source, such as "ashby:fiordo". */
export const boardKey = ({ ats, slug }: Company) => `${ats}:${slug}`;

/** The whole list. More boards than this need a look at the daily run first. */
export const companyListSchema = z
  .array(companySchema)
  .max(100)
  .refine((companies) => new Set(companies.map(boardKey)).size === companies.length, {
    message: "A board is on the list twice",
  });
