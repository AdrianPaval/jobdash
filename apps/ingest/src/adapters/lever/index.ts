import { z } from "zod";
import type { Adapter } from "../adapter";
import { boardAdapter, mostName } from "../board";
import { categoryOfOpening } from "../board-category";
import { openToItaly, placeIn } from "../board-place";
import { NO_SALARY, salaryFrom } from "../board-salary";
import type { Company } from "../company";
import type { Mapped } from "../read-items";
import { recorded } from "./recorded";

/** https://github.com/lever/postings-api. Without a limit, one answer has every job. */
const HOSTS = { eu: "https://api.eu.lever.co", other: "https://api.lever.co" };

const WORK_MODES = {
  remote: "remote",
  hybrid: "hybrid",
  // The documentation says one, the boards the other.
  "on-site": "onsite",
  onsite: "onsite",
  unspecified: "unknown",
} as const;

const itemSchema = z.object({
  id: z.string(),
  text: z.string(),
  categories: z.object({
    department: z.string().nullish(),
    team: z.string().nullish(),
    location: z.string().nullish(),
    allLocations: z.array(z.string()).default([]),
  }),
  /** Of `categories.location`. The other places have no country. */
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .nullish(),
  workplaceType: z.enum(Object.keys(WORK_MODES) as (keyof typeof WORK_MODES)[]),
  createdAt: z
    .number()
    .int()
    .positive()
    .transform((value) => new Date(value)),
  hostedUrl: z.string(),
  applyUrl: z.string(),
  description: z.string(),
  lists: z.array(z.object({ text: z.string(), content: z.string() })),
  additional: z.string(),
  salaryRange: z
    .object({
      min: z.number().nonnegative().nullish(),
      max: z.number().nonnegative().nullish(),
      currency: z.string(),
      interval: z.string(),
    })
    .nullish(),
});
type Item = z.infer<typeof itemSchema>;

function placesOf({ categories, country }: Item, isRemote: boolean) {
  const first = placeIn(categories.location ?? "", isRemote);
  // "Milan, Italy" has its city apart, "Italy" has none, and a place we don't know is a city.
  const city = first.city ?? (first.countries ? null : first.text || null);
  const known = country ? { ...first, city, countries: [country] } : first;
  const others = categories.allLocations.filter((name) => name.trim() !== first.text);
  return [known, ...others.map((name) => placeIn(name, isRemote))];
}

const escaped = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** The description comes in pieces, some with a heading. */
const descriptionOf = ({ description, lists, additional }: Item) =>
  [
    description,
    ...lists.map(({ text, content }) => `<h3>${escaped(text)}</h3><ul>${content}</ul>`),
    additional,
  ].join("");

const mapItem =
  ({ name }: Company) =>
  (raw: unknown): Mapped => {
    const parsed = itemSchema.safeParse(raw);
    if (!parsed.success || !parsed.data.text.trim()) return "invalid";
    const item = parsed.data;
    const workMode = WORK_MODES[item.workplaceType];
    const place = openToItaly(placesOf(item, workMode === "remote"), workMode);
    if (typeof place === "string") return place;
    const category = categoryOfOpening(item.text, [
      item.categories.team,
      item.categories.department,
    ]);
    if (!category) return "skipped";
    return {
      sourceId: item.id,
      title: item.text,
      companyName: name,
      category,
      url: item.hostedUrl,
      applyUrl: item.applyUrl,
      descriptionHtml: descriptionOf(item),
      hasFullDescription: true,
      ...place,
      ...(item.salaryRange ? salaryFrom(item.salaryRange) : NO_SALARY),
      postedAt: item.createdAt,
      expiresAt: null,
    };
  };

const textSchema = z.object({
  descriptionPlain: z.string(),
  additionalPlain: z.string().default(""),
});

export const lever = (company: Company): Adapter =>
  boardAdapter(company, {
    url: `${HOSTS[company.hostRegion ?? "other"]}/v0/postings/${company.slug}?mode=json`,
    itemsOf: (answer) => z.array(z.unknown()).safeParse(answer).data ?? null,
    areOurs: (items) =>
      mostName(
        items.map((item) => {
          const { data } = textSchema.safeParse(item);
          return data ? `${data.descriptionPlain} ${data.additionalPlain}` : "";
        }),
        company,
      ),
    mapItem: mapItem(company),
    recorded,
  });
