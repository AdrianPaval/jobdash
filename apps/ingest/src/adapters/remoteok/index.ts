import { eligibleCountriesIn, requestsPerDay } from "@jobdash/core";
import { z } from "zod";
import type { Adapter } from "../adapter";
import { readItems, type Mapped } from "../read-items";
import { categoryOfTitle } from "../title-category";
import { recorded } from "./recorded";

/** https://remoteok.com/api: the newest 100 jobs, which are 4 or 5 days, after a notice. */
const FEED = "https://remoteok.com/api";

/**
 * Remote OK adds this to each description. The tag is the address of whoever asked for the feed, so
 * it is no use to the reader and must not be stored.
 */
const NOTE_FOR_APPLICANTS = /\s*Please mention the word \*\*[\s\S]*$/;

/** Most descriptions are UTF-8 that was read as Latin-1 and encoded again: "â€™" for "’". */
function repaired(text: string) {
  return text.replace(/[\u00c2-\u00f4][\u0080-\u00bf]{1,3}/g, (letters) => {
    try {
      const bytes = Uint8Array.from(letters, (letter) => letter.charCodeAt(0));
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return letters;
    }
  });
}

const text = z.string().transform(repaired);
const itemSchema = z.object({
  id: z.string(),
  url: z.string(),
  position: text,
  company: text,
  location: text,
  description: text,
  date: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  salary_min: z.number().nonnegative(),
  salary_max: z.number().nonnegative(),
});
function mapItem(raw: unknown): Mapped {
  const parsed = itemSchema.safeParse(raw);
  if (!parsed.success || !parsed.data.position.trim()) return "invalid";
  const item = parsed.data;
  const category = categoryOfTitle(item.position);
  if (!category) return "skipped";
  return {
    sourceId: item.id,
    title: item.position,
    companyName: item.company,
    category,
    url: item.url,
    // The feed's own `apply_url` is this page too.
    applyUrl: item.url,
    descriptionHtml: item.description.replace(NOTE_FOR_APPLICANTS, ""),
    hasFullDescription: true,
    workMode: "remote",
    eligibleCountries: eligibleCountriesIn(item.location),
    locationText: item.location.trim() || null,
    city: null,
    country: null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    // The feed gives no currency and no period, so an amount is only ever text (ADR 0025).
    salaryText: [item.salary_min, item.salary_max].filter(Boolean).join("–") || null,
    postedAt: item.date,
    expiresAt: null,
  };
}

const isNotice = (item: unknown) =>
  typeof item === "object" && item !== null && "legal" in item && !("id" in item);

export const remoteok: Adapter = {
  key: "remoteok",
  limits: { requestsPerDay: requestsPerDay("remoteok"), minutesBetweenRuns: 60 },
  async fetchPage(_cursor, http) {
    const answer = z.array(z.unknown()).safeParse(await http.getJson(FEED));
    if (!answer.success) throw new Error("unexpected_answer");
    const items = answer.data.filter((item) => !isNotice(item));
    return { ...readItems(items, mapItem), next: null };
  },
  // A posting leaves the feed because 100 newer ones came, so a week without it is a guess that it
  // has closed. The feed has no better sign.
  closeAfterMissedRuns: 7,
  recorded,
};
