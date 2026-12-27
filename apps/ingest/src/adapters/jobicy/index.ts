import { eligibleCountriesIn, type Category } from "@jobdash/core";
import { z } from "zod";
import type { Adapter } from "../adapter";
import { readItems, type Mapped } from "../read-items";
import { recorded } from "./recorded";

/** https://jobicy.com/jobs-rss-feed: every job published in the last 7 days, newest first. */
const FEED = "https://jobicy.com/api/jobs?count=100";

/**
 * Jobicy's own list (`?get=industries`, 2026-12-27). Null is outside our allowlist. A name that
 * isn't here makes the item invalid: a renamed category must not drop its jobs in silence.
 */
const INDUSTRIES = new Map<string, Category | null>([
  ["Software Engineering", "software"],
  ["Data Science & Analytics", "data"],
  ["DevOps & Infrastructure", "devops"],
  ["QA & Testing", "qa"],
  ["Web, UI & UX Design", "design"],
  ["Creative & Design", "design"],
  ["Product & Operations", "product"],
  ["Technical Support", "it_support"],
  ["Cybersecurity", "security"],
  ["Admin & Virtual Assistance", null],
  ["Business Development", null],
  ["Content & Editorial", null],
  ["Customer Support & Success", null],
  ["Education & E-learning", null],
  ["Finance & Accounting", null],
  ["Healthcare & Medical", null],
  ["HR & Recruiting", null],
  ["Legal & Compliance", null],
  ["Marketing & Sales", null],
  ["Project & Program Management", null],
  ["Sales", null],
  ["SEO", null],
]);

/** https://jobicy.com/jobs-rss-feed: whether postings are still open, up to 100 at a time. */
const STATUS = "https://jobicy.com/api/jobs/status";
const statusSchema = z.object({
  jobs: z.array(
    z.object({ id: z.number().int(), status: z.enum(["active", "closed", "unknown"]) }),
  ),
});

const PERIODS = new Map([
  ["yearly", "year"],
  ["monthly", "month"],
  ["daily", "day"],
  ["hourly", "hour"],
] as const);

const answerSchema = z.object({
  jobs: z.array(z.unknown()),
  nextCursor: z.string().min(1).nullable(),
});

const date = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const amount = z
  .number()
  .nonnegative()
  .nullish()
  .transform((value) => value || null);
const itemSchema = z.object({
  id: z.number().int(),
  url: z.string(),
  jobTitle: z.string(),
  companyName: z.string(),
  jobIndustry: z.array(z.string()).min(1),
  jobGeo: z.string(),
  jobDescription: z.string(),
  pubDate: date,
  expiryDate: date.nullish(),
  salaryMin: amount,
  salaryMax: amount,
  salaryCurrency: z.string().nullish(),
  salaryPeriod: z.string().nullish(),
});
type Item = z.infer<typeof itemSchema>;

/** "Product & Operations" is mostly operations, so its title has to say product. */
const isKept = (category: Category, title: string) =>
  category !== "product" || /\bproduct\b/i.test(title);

function salaryOf({ salaryMin, salaryMax, salaryCurrency, salaryPeriod }: Item) {
  const none = { salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null };
  if (salaryMin === null && salaryMax === null) return { ...none, salaryText: null };
  const period = (PERIODS as Map<string | null | undefined, "year" | "month" | "day" | "hour">).get(
    salaryPeriod,
  );
  if (period && salaryCurrency?.length === 3)
    return { salaryMin, salaryMax, salaryCurrency, salaryPeriod: period, salaryText: null };
  // Amounts we can't place are kept as they were written.
  const parts = [[salaryMin, salaryMax].filter(Boolean).join("–"), salaryCurrency, salaryPeriod];
  return { ...none, salaryText: parts.filter(Boolean).join(" ") };
}

function mapItem(raw: unknown): Mapped {
  const parsed = itemSchema.safeParse(raw);
  if (!parsed.success) return "invalid";
  const item = parsed.data;
  const categories = item.jobIndustry.map((name) => INDUSTRIES.get(name.trim()));
  const category = categories.find((found) => found != null);
  if (!category) return categories.includes(undefined) ? "invalid" : "skipped";
  if (!isKept(category, item.jobTitle)) return "skipped";
  const location = item.jobGeo.replace(/\s+/g, " ").trim();
  return {
    sourceId: String(item.id),
    title: item.jobTitle,
    companyName: item.companyName,
    category,
    url: item.url,
    // Jobicy asks that applying goes through its own page.
    applyUrl: item.url,
    descriptionHtml: item.jobDescription,
    hasFullDescription: true,
    workMode: "remote",
    eligibleCountries: eligibleCountriesIn(location),
    locationText: location || null,
    city: null,
    country: null,
    ...salaryOf(item),
    postedAt: item.pubDate,
    expiresAt: item.expiryDate ?? null,
  };
}

export const jobicy: Adapter = {
  key: "jobicy",
  // A week of jobs is 10 to 20 pages, and a month of open ones up to 30 questions about them. This
  // leaves room for a few runs by hand.
  limits: { requestsPerDay: 200, minutesBetweenRuns: 60 },
  async fetchPage(cursor, http) {
    const url = cursor ? `${FEED}&cursor=${encodeURIComponent(cursor)}` : FEED;
    const answer = answerSchema.safeParse(await http.getJson(url));
    if (!answer.success) throw new Error("unexpected_answer");
    return { ...readItems(answer.data.jobs, mapItem), next: answer.data.nextCursor };
  },
  // The feed is one week long, so an open posting leaves it too.
  closeAfterMissedRuns: null,
  checkOpen: {
    idsPerRequest: 100,
    closeReason: "status_closed",
    async ask(sourceIds, http) {
      const answer = statusSchema.safeParse(
        await http.getJson(`${STATUS}?ids=${sourceIds.join()}`),
      );
      if (!answer.success) throw new Error("unexpected_answer");
      const withStatus = (wanted: string) =>
        answer.data.jobs.filter(({ status }) => status === wanted).map(({ id }) => String(id));
      return { open: withStatus("active"), closed: withStatus("closed") };
    },
  },
  recorded,
};
