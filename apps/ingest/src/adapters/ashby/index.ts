import { eligibleCountriesIn } from "@jobdash/core";
import { z } from "zod";
import type { Adapter } from "../adapter";
import { boardAdapter, mostName } from "../board";
import { categoryOfOpening } from "../board-category";
import { openToItaly, placeIn, type Place } from "../board-place";
import { NO_SALARY, salaryFrom } from "../board-salary";
import type { Company } from "../company";
import type { Mapped } from "../read-items";
import { recorded } from "./recorded";

/** https://developers.ashbyhq.com/docs/public-job-posting-api */
const BOARD = "https://api.ashbyhq.com/posting-api/job-board";

const answerSchema = z.object({ jobs: z.array(z.unknown()) });

const text = z.string().nullish();
const placeSchema = z.object({
  location: z.string(),
  address: z
    .object({
      postalAddress: z.object({ addressLocality: text, addressCountry: text }).nullish(),
    })
    .nullish(),
});
const itemSchema = placeSchema.extend({
  id: z.string(),
  title: z.string(),
  department: text,
  team: text,
  secondaryLocations: z.array(placeSchema),
  publishedAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  isListed: z.boolean(),
  /** `isRemote` is no use: it is true for hybrid jobs too. */
  workplaceType: z.enum(["OnSite", "Hybrid", "Remote"]).nullable(),
  jobUrl: z.string(),
  applyUrl: z.string(),
  descriptionHtml: z.string(),
  shouldDisplayCompensationOnJobPostings: z.boolean(),
  compensation: z
    .object({
      summaryComponents: z.array(
        z.object({
          compensationType: z.string(),
          interval: text,
          currencyCode: text,
          minValue: z.number().nonnegative().nullish(),
          maxValue: z.number().nonnegative().nullish(),
        }),
      ),
    })
    .nullish(),
});
type Item = z.infer<typeof itemSchema>;

const WORK_MODES = { OnSite: "onsite", Hybrid: "hybrid", Remote: "remote" } as const;

function placeOf({ location, address }: z.infer<typeof placeSchema>, isRemote: boolean): Place {
  const { addressLocality, addressCountry } = address?.postalAddress ?? {};
  if (!addressCountry?.trim()) return placeIn(location, isRemote);
  return {
    text: location.trim(),
    city: addressLocality?.trim() || null,
    countries: eligibleCountriesIn(addressCountry),
    isRemote,
  };
}

function salaryOf({ shouldDisplayCompensationOnJobPostings, compensation }: Item) {
  const salary = compensation?.summaryComponents.find(
    ({ compensationType }) => compensationType === "Salary",
  );
  if (!shouldDisplayCompensationOnJobPostings || !salary) return NO_SALARY;
  const { minValue: min, maxValue: max, currencyCode: currency, interval } = salary;
  return salaryFrom({ min, max, currency, interval });
}

const mapItem =
  ({ name }: Company) =>
  (raw: unknown): Mapped => {
    const parsed = itemSchema.safeParse(raw);
    if (!parsed.success || !parsed.data.title.trim()) return "invalid";
    const item = parsed.data;
    if (!item.isListed) return "skipped";
    const workMode = item.workplaceType ? WORK_MODES[item.workplaceType] : "unknown";
    const place = openToItaly(
      [item, ...item.secondaryLocations].map((one) => placeOf(one, workMode === "remote")),
      workMode,
    );
    if (typeof place === "string") return place;
    const category = categoryOfOpening(item.title, [item.team, item.department]);
    if (!category) return "skipped";
    return {
      sourceId: item.id,
      title: item.title,
      companyName: name,
      category,
      url: item.jobUrl,
      applyUrl: item.applyUrl,
      descriptionHtml: item.descriptionHtml,
      hasFullDescription: true,
      ...place,
      ...salaryOf(item),
      postedAt: item.publishedAt,
      expiresAt: null,
    };
  };

const textSchema = z.object({ descriptionPlain: z.string() });

export const ashby = (company: Company): Adapter =>
  boardAdapter(company, {
    url: `${BOARD}/${company.slug}?includeCompensation=true`,
    itemsOf: (answer) => answerSchema.safeParse(answer).data?.jobs ?? null,
    areOurs: (items) =>
      mostName(
        items.map((item) => textSchema.safeParse(item).data?.descriptionPlain ?? ""),
        company,
      ),
    mapItem: mapItem(company),
    recorded,
  });
