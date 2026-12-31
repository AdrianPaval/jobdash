import { eligibleCountriesIn, requestsPerDay } from "@jobdash/core";
import { z } from "zod";
import type { Adapter } from "../adapter";
import { readItems, type Mapped } from "../read-items";
import { categoryOfTitle } from "../title-category";
import { xmlItems } from "../xml-items";
import { recorded } from "./recorded";

/**
 * https://weworkremotely.com/remote-job-rss-feed: one feed for each category. "Programming" is left
 * out, because all its jobs are in the other feeds too.
 */
const FEEDS = [
  "remote-full-stack-programming-jobs",
  "remote-back-end-programming-jobs",
  "remote-front-end-programming-jobs",
  "remote-devops-sysadmin-jobs",
  "remote-design-jobs",
  "remote-product-jobs",
];

const date = z
  .string()
  .transform((value) => new Date(value))
  .refine((value) => !Number.isNaN(value.getTime()));
const itemSchema = z.object({
  title: z.string(),
  region: z.string(),
  country: z.string().default(""),
  description: z.string(),
  pubDate: date,
  expires_at: z
    .literal("")
    .transform(() => null)
    .or(date)
    .default(null),
  guid: z.string(),
});

/** "Company: Title". A title may have a colon too, so the first one counts. */
const TITLE = /^(.+?)\s*:\s+(.+)$/;

function mapItem(raw: unknown): Mapped {
  const parsed = itemSchema.safeParse(raw);
  const [, companyName, title] = TITLE.exec(parsed.data?.title ?? "") ?? [];
  if (!parsed.success || !companyName || !title) return "invalid";
  const item = parsed.data;
  // Their "DevOps" and "Product" have sales jobs too.
  const category = categoryOfTitle(title);
  if (!category) return "skipped";
  // When there is a country, the region is always "Anywhere", but the job is in that country.
  const location = (item.country || item.region).replace(/\p{Regional_Indicator}+\s*/gu, "");
  return {
    // The same in every feed, unlike the link, which names the feed.
    sourceId: item.guid,
    title,
    companyName,
    category,
    url: item.guid,
    applyUrl: item.guid,
    descriptionHtml: item.description,
    hasFullDescription: true,
    workMode: "remote",
    eligibleCountries: eligibleCountriesIn(location),
    locationText: location || null,
    city: null,
    country: null,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    salaryText: null,
    postedAt: item.pubDate,
    expiresAt: item.expires_at,
  };
}

export const weworkremotely: Adapter = {
  key: "weworkremotely",
  // The feeds say that they are good for an hour (`ttl`).
  limits: { requestsPerDay: requestsPerDay("weworkremotely"), minutesBetweenRuns: 60 },
  async fetchPage(cursor, http) {
    const feed = cursor ?? FEEDS[0];
    const items = xmlItems(await http.getXml(`https://weworkremotely.com/categories/${feed}.rss`), {
      root: "rss",
      item: "item",
    });
    // No category is ever without jobs, and one empty feed would hide behind the five others.
    if (!items?.length) throw new Error("unexpected_answer");
    const next = FEEDS[FEEDS.findIndex((name) => name === feed) + 1] ?? null;
    return { ...readItems(items, mapItem), next };
  },
  // Most close by their expiry. This is for those that are taken down before it.
  closeAfterMissedRuns: 7,
  recorded,
};
