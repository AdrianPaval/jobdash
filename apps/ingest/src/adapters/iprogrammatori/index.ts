import { z } from "zod";
import type { Adapter } from "../adapter";
import { readItems, type Mapped } from "../read-items";
import { categoryOfTitle } from "../title-category";
import { xmlItems } from "../xml-items";
import { isItalianProvince } from "./provinces";
import { recorded } from "./recorded";

/** https://www.iprogrammatori.it/rss/feedrss.aspx: the feed for aggregators, which must name it. */
const FEED = "https://www.iprogrammatori.it/rss/offerte-lavoro-crawler.xml";

/** Where a province stands when the job is done from home, in Italy. */
const AT_HOME = "Smart Working";

const itemSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string(),
  /** Plain text, with its ampersands escaped. The requirements are its last part. */
  content: z.string(),
  city: z.string().refine((city) => city === AT_HOME || isItalianProvince(city)),
  company: z.string(),
  date: z
    .string()
    .regex(/^\d{2}\/\d{2}\/\d{4}$/)
    .transform((date) => date.split("/").reverse().join("-"))
    .pipe(z.iso.date())
    .transform((date) => new Date(date)),
});

/** Not kinds that we keep, whatever they manage. */
const MANAGERS = /\b(project (manager|management)|pmo)\b/i;

/**
 * There is no field for it, but some titles say it. Otherwise a province says nothing about it. Only
 * what stands for the place counts: "Hybrid Cloud Engineer" and "Remote Debugging" don't.
 */
const HYBRID =
  /(?<!\p{L}|cloud )ibrid[oa](?!\p{L})|(?<!\p{L})hybrid(?=\s*($|[-/(),]))|\b(giorn[io]|days?) .*(remot[oe]|smart working)/iu;
const ON_SITE = /(?<!\bnon )\bin presenza\b|\bon-?site\b/i;
const REMOTE = /(?<!\b(no|non|non da) )\bremoto\b|\bfull[- ]remote\b|\bremote(?=\s*($|[-/(),]))/i;
function workModeOf(title: string, isAtHome: boolean) {
  if (HYBRID.test(title)) return "hybrid";
  if (ON_SITE.test(title)) return "onsite";
  return isAtHome || REMOTE.test(title) ? "remote" : "unknown";
}

const paragraphs = (text: string) =>
  text
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .split(/\s*\n\s*/)
    .filter(Boolean)
    .map((line) => `<p>${line}</p>`)
    .join("");

function mapItem(raw: unknown): Mapped {
  const parsed = itemSchema.safeParse(raw);
  if (!parsed.success || !parsed.data.title) return "invalid";
  const item = parsed.data;
  const category = MANAGERS.test(item.title) ? null : categoryOfTitle(item.title);
  if (!category) return "skipped";
  const isAtHome = item.city === AT_HOME;
  const workMode = workModeOf(item.title, isAtHome);
  return {
    sourceId: item.id,
    title: item.title,
    companyName: item.company,
    category,
    url: item.url,
    applyUrl: item.url,
    descriptionHtml: paragraphs(item.content),
    hasFullDescription: true,
    workMode,
    eligibleCountries: workMode === "remote" ? ["IT"] : null,
    locationText: item.city,
    city: isAtHome ? null : item.city,
    country: "IT",
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    salaryText: null,
    postedAt: item.date,
    expiresAt: null,
  };
}

export const iprogrammatori: Adapter = {
  key: "iprogrammatori",
  // One request a day, whoever starts the run (ADR 0019), and three more tries if it fails.
  limits: { requestsPerDay: 4, minutesBetweenRuns: 20 * 60 },
  async fetchPage(_cursor, http) {
    const items = xmlItems(await http.getXml(FEED), { root: "iprogrammatori", item: "job" });
    // It is never without jobs.
    if (!items?.length) throw new Error("unexpected_answer");
    return { ...readItems(items, mapItem), next: null };
  },
  // The feed has only a part of the site's jobs, so a job may be missing for a while.
  closeAfterMissedRuns: 7,
  recorded,
};
