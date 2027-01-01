import type { CV_LANGUAGES } from "@jobdash/db/schema/cv";
import { z } from "zod";
import { CV_ENTRY_LIMITS, CV_LINK_LIMITS, CV_TEXT_LIMITS, EMAIL } from "./limits";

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
const url = orEmpty(z.url({ protocol: /^https?$/ }).max(CV_ENTRY_LIMITS.url));
/** "2023-04", or "2019" when the month isn't known. */
const yearMonth = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/);
const id = z.string().min(6).max(16);
const highlights = z
  .array(z.string().trim().min(1).max(CV_ENTRY_LIMITS.highlight))
  .max(CV_ENTRY_LIMITS.highlights);
/** Tags: each is also one of the CV's own skills. */
const skillIds = z.array(z.number().int().positive()).max(CV_ENTRY_LIMITS.tags);

/** An entry with a start and an end. A null end is "present". */
const dated = <Shape extends z.ZodRawShape>(shape: Shape) =>
  z
    .object({ id, start: yearMonth.nullable(), end: yearMonth.nullable(), ...shape })
    .superRefine((entry, context) => {
      const { start, end } = entry as { start: string | null; end: string | null };
      if (!start || !end) return;
      const shared = Math.min(start.length, end.length);
      if (end.slice(0, shared) < start.slice(0, shared))
        context.addIssue({
          code: "custom",
          path: ["end"],
          message: "The end is before the start",
          params: { reason: "endBefore" },
        });
    });

const { title, long, count } = CV_ENTRY_LIMITS;
const jobText = {
  role: text(title),
  organisation: text(title),
  location: text(CV_ENTRY_LIMITS.location),
  description: text(long),
  highlights,
};
const projectText = {
  name: text(title),
  role: text(title),
  url,
  description: text(long),
  highlights,
};
const link = z.object({ id, label: text(CV_LINK_LIMITS.label), url });
const education = dated({
  qualification: text(title),
  institution: text(title),
  notes: text(long),
});
const certification = z.object({
  id,
  name: text(title),
  issuer: text(title),
  issued: yearMonth.nullable(),
  url,
});

const list = <Entry extends z.ZodType<{ id: string }>>(entry: Entry, max: number) =>
  z
    .array(entry)
    .max(max)
    .refine((entries) => new Set(entries.map(({ id }) => id)).size === entries.length, {
      message: "Two entries have the same ID",
    });
/**
 * The lists as the page saves them, each as a whole. A page from before the tags sends none: then a job or
 * a project keeps those it has.
 */
export const CvLists = z.object({
  links: list(link, CV_LINK_LIMITS.count),
  experience: list(dated({ ...jobText, skillIds: skillIds.optional() }), count.experience),
  projects: list(dated({ ...projectText, skillIds: skillIds.optional() }), count.projects),
  education: list(education, count.education),
  certifications: list(certification, count.certifications),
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
      links: z.array(link).max(CV_LINK_LIMITS.count),
    }),
    summary: text(CV_TEXT_LIMITS.summary),
    experience: z
      .array(dated({ ...jobText, skillIds: skillIds.default([]) }))
      .max(count.experience),
    education: z.array(education).max(count.education),
    projects: z
      .array(dated({ ...projectText, skillIds: skillIds.default([]) }))
      .max(count.projects),
    certifications: z.array(certification).max(count.certifications),
    privacyConsent: z.boolean(),
  })
  .refine((content) => new TextEncoder().encode(JSON.stringify(content)).length <= MAX_BYTES, {
    message: "The CV is over 64 KB",
    params: { reason: "tooBig" },
  });
export type CvContent = z.infer<typeof CvContent>;

/** Why a stored CV can't be read, for its owner. */
export type DamageReason =
  | "date"
  | "email"
  | "endBefore"
  | "missing"
  | "notJson"
  | "other"
  | "tooBig"
  | "tooLong"
  | "tooMany"
  | "url"
  | "version";
export type CvDamage = {
  /** Where it is. Empty when it is about all of it. */
  path: (string | number)[];
  reason: DamageReason;
  /** How much would have fitted. */
  max?: number;
};

export type ParsedCvContent =
  | { ok: true; content: CvContent }
  /** Never dropped: what was saved, and the first thing that doesn't fit. */
  | { ok: false; raw: unknown; issue: CvDamage };

/** Reads a stored CV. Every read goes through here, so that an older version is upgraded first. */
export function parseCvContent(stored: string, version: number): ParsedCvContent {
  let raw: unknown;
  try {
    raw = JSON.parse(stored);
  } catch {
    return { ok: false, raw: stored, issue: { path: [], reason: "notJson" } };
  }
  if (version !== CV_CONTENT_VERSION)
    return { ok: false, raw, issue: { path: [], reason: "version" } };
  const { success, data, error } = CvContent.safeParse(raw);
  if (success) return { ok: true, content: data };
  return { ok: false, raw, issue: damageOf(raw, error.issues[0]) };
}

function damageOf(raw: unknown, issue: z.core.$ZodIssue | undefined): CvDamage {
  const path = (issue?.path ?? []).map((key) => (typeof key === "symbol" ? String(key) : key));
  const found = path.reduce<unknown>(
    (value, key) => (value as Record<string | number, unknown> | null | undefined)?.[key],
    raw,
  );
  if (found === undefined) return { path, reason: "missing" };
  switch (issue?.code) {
    case "too_big": {
      const reason = issue.origin === "array" ? "tooMany" : "tooLong";
      return { path, reason, max: Number(issue.maximum) };
    }
    case "invalid_format":
      if (issue.format === "regex") return { path, reason: "date" };
      if (issue.format === "email") return { path, reason: "email" };
      if (issue.format === "url") return { path, reason: "url" };
      return { path, reason: "other" };
    case "custom":
      return { path, reason: (issue.params?.reason as DamageReason | undefined) ?? "other" };
    default:
      return { path, reason: "other" };
  }
}

/** For us, without a word of the CV: only where it doesn't fit, and why. */
export const logDamage = ({ path, reason }: CvDamage) => {
  console.error(`The content of a CV doesn't fit: ${path.join(".") || "all of it"} (${reason})`);
};

/** The content with only the tags that are skills of the CV, each once. */
export function keepTags(content: CvContent, onCv: ReadonlySet<number>): CvContent {
  const keep = <Entry extends { skillIds: number[] }>(entries: Entry[]) =>
    entries.map((entry) => ({
      ...entry,
      skillIds: [...new Set(entry.skillIds)].filter((id) => onCv.has(id)),
    }));
  return {
    ...content,
    experience: keep(content.experience),
    projects: keep(content.projects),
  };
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
