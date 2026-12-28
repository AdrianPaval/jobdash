import { z } from "zod";
import type { Adapter } from "../adapter";
import { boardAdapter, everyJobNames } from "../board";
import { categoryOfOpening } from "../board-category";
import { openToItaly, type Place } from "../board-place";
import { NO_SALARY, salaryFrom } from "../board-salary";
import type { Company } from "../company";
import type { Mapped } from "../read-items";
import { recorded } from "./recorded";

/** https://docs.recruitee.com/reference/offers. One answer has every job. */
const urlOf = (slug: string) => `https://${slug}.recruitee.com/api/offers/`;

const answerSchema = z.object({ offers: z.array(z.unknown()) });

/** Such as "2026-06-15 06:00:00 UTC". */
const dateSchema = z
  .string()
  .regex(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d UTC$/)
  .transform((value) => value.replace(" UTC", "Z").replace(" ", "T"))
  .pipe(z.iso.datetime())
  .transform((value) => new Date(value));

/** A number, or one as text. */
const amountSchema = z.coerce.number().nonnegative().nullish();

const itemSchema = z.object({
  id: z.number().int(),
  status: z.string(),
  title: z.string(),
  department: z.string().nullish(),
  careers_url: z.string(),
  careers_apply_url: z.string(),
  description: z.string(),
  requirements: z.string().nullish(),
  remote: z.boolean(),
  hybrid: z.boolean(),
  on_site: z.boolean(),
  locations: z.array(
    z.object({
      city: z.string().nullish(),
      country: z.string(),
      country_code: z.string().regex(/^[A-Z]{2}$/),
    }),
  ),
  published_at: dateSchema,
  close_at: dateSchema.nullish(),
  salary: z
    .object({
      min: amountSchema,
      max: amountSchema,
      period: z.string().nullish(),
      currency: z.string().nullish(),
    })
    .nullish(),
});
type Item = z.infer<typeof itemSchema>;

const placesOf = ({ locations, remote }: Item): Place[] =>
  locations.map(({ city, country, country_code }) => ({
    text: [city?.trim(), country].filter(Boolean).join(", "),
    city: city?.trim() || null,
    countries: [country_code],
    isRemote: remote,
  }));

/** A job can offer more than one: the one with the most freedom counts. */
function workModeOf({ remote, hybrid, on_site }: Item) {
  if (remote) return "remote";
  if (hybrid) return "hybrid";
  return on_site ? "onsite" : "unknown";
}

const mapItem =
  ({ name }: Company) =>
  (raw: unknown): Mapped => {
    const parsed = itemSchema.safeParse(raw);
    if (!parsed.success || !parsed.data.title.trim()) return "invalid";
    const item = parsed.data;
    if (item.status !== "published") return "skipped";
    const place = openToItaly(placesOf(item), workModeOf(item));
    if (typeof place === "string") return place;
    const category = categoryOfOpening(item.title, [item.department]);
    if (!category) return "skipped";
    const { salary } = item;
    return {
      sourceId: String(item.id),
      title: item.title,
      companyName: name,
      category,
      url: item.careers_url,
      applyUrl: item.careers_apply_url,
      descriptionHtml: `${item.description}${item.requirements ?? ""}`,
      hasFullDescription: true,
      ...place,
      ...(salary
        ? salaryFrom({ ...salary, interval: salary.period ? `per-${salary.period}` : null })
        : NO_SALARY),
      postedAt: item.published_at,
      expiresAt: item.close_at ?? null,
    };
  };

export const recruitee = (company: Company): Adapter =>
  boardAdapter(company, {
    url: urlOf(company.slug),
    itemsOf: (answer) => answerSchema.safeParse(answer).data?.offers ?? null,
    areOurs: (items) => everyJobNames(items, company),
    mapItem: mapItem(company),
    recorded,
  });
