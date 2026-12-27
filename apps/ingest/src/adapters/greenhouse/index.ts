import { Parser } from "htmlparser2";
import { z } from "zod";
import type { Adapter } from "../adapter";
import { boardAdapter } from "../board";
import { categoryOfOpening } from "../board-category";
import { openToItaly, placesIn } from "../board-place";
import { NO_SALARY } from "../board-salary";
import type { Company } from "../company";
import type { Mapped } from "../read-items";
import { recorded } from "./recorded";

/** https://developers.greenhouse.io/job-board.html */
const BOARDS = "https://boards-api.greenhouse.io/v1/boards";

const answerSchema = z
  .object({ jobs: z.array(z.unknown()), meta: z.object({ total: z.number() }) })
  .refine(({ jobs, meta }) => jobs.length === meta.total);

const itemSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  absolute_url: z.string(),
  /** Every place in one text, such as "Rome, Italy; Germany, Remote". There is no work mode. */
  location: z.object({ name: z.string() }),
  first_published: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  content: z.string(),
  departments: z.array(z.object({ name: z.string() })),
});

/** The description comes as HTML that was escaped once more. */
function unescaped(content: string) {
  let html = "";
  const parser = new Parser({ ontext: (part) => (html += part) });
  parser.end(content);
  return html;
}

const mapItem =
  ({ name }: Company) =>
  (raw: unknown): Mapped => {
    const parsed = itemSchema.safeParse(raw);
    if (!parsed.success || !parsed.data.title.trim()) return "invalid";
    const item = parsed.data;
    const places = item.location.name.split(";").flatMap((text) => placesIn(text));
    const place = openToItaly(places, "unknown");
    if (typeof place === "string") return place;
    const category = categoryOfOpening(
      item.title,
      item.departments.map((department) => department.name),
    );
    if (!category) return "skipped";
    return {
      sourceId: String(item.id),
      title: item.title,
      companyName: name,
      category,
      // The employer's own page. Applying is on it too.
      url: item.absolute_url,
      applyUrl: item.absolute_url,
      descriptionHtml: unescaped(item.content),
      hasFullDescription: true,
      ...place,
      ...NO_SALARY,
      postedAt: item.first_published,
      expiresAt: null,
    };
  };

const ownerSchema = z.object({ company_name: z.string() });
const simple = (name = "") => name.trim().toLowerCase();

export const greenhouse = (company: Company): Adapter =>
  boardAdapter(company, {
    url: `${BOARDS}/${company.slug}/jobs?content=true`,
    itemsOf: (answer) => answerSchema.safeParse(answer).data?.jobs ?? null,
    areOurs: (items) =>
      items.every(
        (item) => simple(ownerSchema.safeParse(item).data?.company_name) === simple(company.name),
      ),
    mapItem: mapItem(company),
    recorded,
  });
