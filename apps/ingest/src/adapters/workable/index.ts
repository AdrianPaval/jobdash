import { eligibleCountriesIn } from "@jobdash/core";
import { z } from "zod";
import type { Adapter } from "../adapter";
import { boardAdapter, isNameOf } from "../board";
import { categoryOfOpening } from "../board-category";
import { openToItaly, type Place } from "../board-place";
import { NO_SALARY } from "../board-salary";
import type { Company } from "../company";
import type { Mapped } from "../read-items";
import { recorded } from "./recorded";

/** https://help.workable.com/hc/en-us/articles/115012771647. It redirects to another address. */
const ACCOUNTS = "https://www.workable.com/api/accounts";

const answerSchema = z.object({ name: z.string(), jobs: z.array(z.unknown()) });

const itemSchema = z.object({
  shortcode: z.string().min(1),
  title: z.string(),
  url: z.string(),
  application_url: z.string(),
  /** Remote. The board doesn't tell hybrid from on site. */
  telecommuting: z.boolean(),
  department: z.string().nullish(),
  function: z.string().nullish(),
  published_on: z.iso.date().transform((value) => new Date(value)),
  description: z.string(),
  locations: z.array(
    z.object({
      country: z.string(),
      countryCode: z.string().nullish(),
      city: z.string().nullish(),
      /** The employer chose not to show it. */
      hidden: z.boolean().default(false),
    }),
  ),
});
type Item = z.infer<typeof itemSchema>;

const placesOf = ({ locations, telecommuting }: Item): Place[] =>
  locations
    .filter(({ hidden }) => !hidden)
    .map(({ country, countryCode, city }) => ({
      text: [city, country].filter(Boolean).join(", "),
      city: city || null,
      countries: countryCode ? [countryCode] : eligibleCountriesIn(country),
      isRemote: telecommuting,
    }));

const repeatedSchema = z.looseObject({ shortcode: z.string(), locations: z.array(z.unknown()) });

/** A job is on the board once for each of its cities. This makes it one job with every city. */
function oncePerJob(items: unknown[]) {
  const jobs = new Map<unknown, unknown>();
  for (const item of items) {
    const { data } = repeatedSchema.safeParse(item);
    // One that we can't read stays apart, and is counted as such.
    const key = data?.shortcode ?? item;
    const before = repeatedSchema.safeParse(jobs.get(key)).data;
    jobs.set(
      key,
      data && before ? { ...before, locations: [...before.locations, ...data.locations] } : item,
    );
  }
  return [...jobs.values()];
}

const mapItem =
  ({ name }: Company) =>
  (raw: unknown): Mapped => {
    const parsed = itemSchema.safeParse(raw);
    if (!parsed.success || !parsed.data.title.trim()) return "invalid";
    const item = parsed.data;
    const place = openToItaly(placesOf(item), "unknown");
    if (typeof place === "string") return place;
    const category = categoryOfOpening(item.title, [item.department, item.function]);
    if (!category) return "skipped";
    return {
      sourceId: item.shortcode,
      title: item.title,
      companyName: name,
      category,
      url: item.url,
      applyUrl: item.application_url,
      descriptionHtml: item.description,
      hasFullDescription: true,
      ...place,
      ...NO_SALARY,
      postedAt: item.published_on,
      expiresAt: null,
    };
  };

export const workable = (company: Company): Adapter =>
  boardAdapter(company, {
    url: `${ACCOUNTS}/${company.slug}?details=true`,
    itemsOf: (answer) => {
      const { data } = answerSchema.safeParse(answer);
      return data ? oncePerJob(data.jobs) : null;
    },
    areOurs: (_items, answer) => isNameOf(company, answerSchema.safeParse(answer).data?.name ?? ""),
    mapItem: mapItem(company),
    recorded,
  });
