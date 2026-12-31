import type { CV_LANGUAGES } from "@jobdash/db/schema/cv";
import { z } from "zod";
import { CV_JOB_LIMITS, CV_TEXT_LIMITS, EMAIL } from "./limits";

export type CvLanguage = (typeof CV_LANGUAGES)[number];

/** Raise it for a renamed, moved or stricter field, and add an upgrader from the version before (ADR 0026). */
export const CV_CONTENT_VERSION = 1;
const MAX_BYTES = 64 * 1024;

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable();
/** Text of a certain form, such as an address. Empty is null here too. */
const orEmpty = <Form extends z.ZodType<string, string>>(form: Form) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .pipe(form.nullable())
    .nullable();
const url = orEmpty(z.url({ protocol: /^https?$/ }).max(500));
/** "2023-04", or "2019" when the month isn't known. */
const yearMonth = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/);
const id = z.string().min(6).max(16);
const highlights = z
  .array(z.string().trim().min(1).max(CV_JOB_LIMITS.highlight))
  .max(CV_JOB_LIMITS.highlights);
/** Tags: each is also one of the CV's own skills. */
const skillIds = z.array(z.number().int().positive()).max(15).default([]);

/** An entry with a start and an end. A null end is "present". */
const dated = <Shape extends z.ZodRawShape>(shape: Shape) =>
  z
    .object({ id, start: yearMonth.nullable(), end: yearMonth.nullable(), ...shape })
    .superRefine((entry, context) => {
      const { start, end } = entry as { start: string | null; end: string | null };
      if (!start || !end) return;
      const shared = Math.min(start.length, end.length);
      if (end.slice(0, shared) < start.slice(0, shared))
        context.addIssue({ code: "custom", path: ["end"], message: "The end is before the start" });
    });

const jobText = {
  role: text(CV_JOB_LIMITS.role),
  organisation: text(CV_JOB_LIMITS.organisation),
  location: text(CV_JOB_LIMITS.location),
  description: text(CV_JOB_LIMITS.description),
  highlights,
};
/** The jobs as the page saves them. Without their tags, which it doesn't show yet (issue #25). */
export const CvJobs = z
  .array(dated(jobText))
  .max(CV_JOB_LIMITS.jobs)
  .refine((jobs) => new Set(jobs.map((job) => job.id)).size === jobs.length, {
    message: "Two jobs have the same ID",
  });

/** What a CV says, in plain text. Its skills and languages aren't here: they are `cv_skill` rows. */
export const CvContent = z
  .object({
    basics: z.object({
      fullName: text(CV_TEXT_LIMITS.fullName),
      headline: text(CV_TEXT_LIMITS.headline),
      email: orEmpty(z.email({ pattern: EMAIL }).max(CV_TEXT_LIMITS.email)),
      phone: text(CV_TEXT_LIMITS.phone),
      location: z.object({
        city: text(CV_TEXT_LIMITS.city),
        country: z.string().length(2).nullable(),
      }),
      links: z.array(z.object({ id, label: text(40), url })).max(6),
    }),
    summary: text(CV_TEXT_LIMITS.summary),
    experience: z.array(dated({ ...jobText, skillIds })).max(CV_JOB_LIMITS.jobs),
    education: z
      .array(dated({ qualification: text(120), institution: text(120), notes: text(1500) }))
      .max(10),
    projects: z
      .array(
        dated({
          name: text(120),
          role: text(120),
          url,
          description: text(1500),
          highlights,
          skillIds,
        }),
      )
      .max(15),
    certifications: z
      .array(
        z.object({ id, name: text(120), issuer: text(120), issued: yearMonth.nullable(), url }),
      )
      .max(20),
    privacyConsent: z.boolean(),
  })
  .refine((content) => new TextEncoder().encode(JSON.stringify(content)).length <= MAX_BYTES, {
    message: "The CV is over 64 KB",
  });
export type CvContent = z.infer<typeof CvContent>;

export type ParsedCvContent =
  | { ok: true; content: CvContent }
  /** Never dropped: what was saved, and the first thing that doesn't fit. */
  | { ok: false; raw: unknown; issue: { path: PropertyKey[]; message: string } };

/** Reads a stored CV. Every read goes through here, so that an older version is upgraded first. */
export function parseCvContent(stored: string, version: number): ParsedCvContent {
  let raw: unknown;
  try {
    raw = JSON.parse(stored);
  } catch {
    return { ok: false, raw: stored, issue: { path: [], message: "Not JSON" } };
  }
  if (version !== CV_CONTENT_VERSION)
    return { ok: false, raw, issue: { path: [], message: `Unknown version ${version}` } };
  const { success, data, error } = CvContent.safeParse(raw);
  if (success) return { ok: true, content: data };
  const [issue] = error.issues;
  return { ok: false, raw, issue: { path: issue?.path ?? [], message: issue?.message ?? "" } };
}

/** A CV with nothing written yet, and valid as it is. */
export const emptyCvContent = (language: CvLanguage, headline: string | null): CvContent => ({
  basics: {
    fullName: null,
    headline,
    email: null,
    phone: null,
    location: { city: null, country: null },
    links: [],
  },
  summary: null,
  experience: [],
  education: [],
  projects: [],
  certifications: [],
  privacyConsent: language === "it",
});

/** The essentials that are missing, by their place. Warnings: they never stop anything. */
export function cvCompleteness({ basics, experience, education, projects }: CvContent): string[] {
  const missing = <Entry extends { id: string }>(
    section: string,
    entries: Entry[],
    fields: (keyof Entry & string)[],
  ) =>
    entries.flatMap((entry) =>
      fields.filter((field) => !entry[field]).map((field) => `${section}.${entry.id}.${field}`),
    );
  return [
    ...(basics.fullName ? [] : ["basics.fullName"]),
    ...(basics.email || basics.phone ? [] : ["basics.contact"]),
    ...missing("experience", experience, ["role", "organisation", "start"]),
    ...missing("education", education, ["qualification", "institution", "start"]),
    ...missing("projects", projects, ["name", "start"]),
  ];
}
