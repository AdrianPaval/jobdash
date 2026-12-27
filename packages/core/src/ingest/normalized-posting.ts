import { CATEGORIES, SALARY_PERIODS, WORK_MODES } from "@jobdash/db/schema/jobs";
import { z } from "zod";

const text = z.string().trim().min(1);
const webAddress = z.url({ protocol: /^https?$/ });

/** ISO country codes. Empty is worldwide, null is not known. */
export const eligibleCountriesSchema = z.array(z.string().length(2)).nullable();

/** One job opening as every adapter hands it over, whatever its source calls the fields. */
export const normalizedPostingSchema = z.object({
  sourceId: text,
  title: text,
  companyName: text,
  category: z.enum(CATEGORIES),
  /** The source's page, for the credit. */
  url: webAddress,
  applyUrl: webAddress,
  /** As the source sent it. It is sanitised when it is stored. */
  descriptionHtml: z.string(),
  hasFullDescription: z.boolean(),
  workMode: z.enum(WORK_MODES),
  eligibleCountries: eligibleCountriesSchema,
  locationText: z.string().nullable(),
  city: z.string().nullable(),
  country: z.string().length(2).nullable(),
  salaryMin: z.number().positive().nullable(),
  salaryMax: z.number().positive().nullable(),
  salaryCurrency: z.string().length(3).nullable(),
  salaryPeriod: z.enum(SALARY_PERIODS).nullable(),
  salaryText: z.string().nullable(),
  postedAt: z.date().nullable(),
  expiresAt: z.date().nullable(),
});

export type NormalizedPosting = z.infer<typeof normalizedPostingSchema>;
export type Category = NormalizedPosting["category"];
