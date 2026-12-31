import { BOARD_REQUESTS_PER_DAY } from "@jobdash/core";
import { z } from "zod";
import type { Adapter } from "./adapter";
import { boardKey, type Company } from "./company";
import { readItems, type Mapped } from "./read-items";

/** What differs between the ATSs. */
type Ats = {
  /** The whole board, in one answer. */
  url: string;
  /** Its jobs, or null when the answer isn't a whole board. */
  itemsOf: (answer: unknown) => unknown[] | null;
  /**
   * Whether the board is the company's, from its jobs, one or more, or from the rest of the answer: a
   * slug can pass to another company.
   */
  areOurs: (items: unknown[], answer: unknown) => boolean;
  mapItem: (item: unknown) => Mapped;
  /** The recorded boards of the fictional companies, by slug. */
  recorded: (slug: string, now: number) => unknown;
};

/** The adapter for one company's board. */
export function boardAdapter(company: Company, ats: Ats): Adapter {
  return {
    key: boardKey(company),
    board: { ats: company.ats, company: company.name },
    // One request a day, whoever starts the run (ADR 0019), and three more tries if it fails.
    limits: { requestsPerDay: BOARD_REQUESTS_PER_DAY, minutesBetweenRuns: 20 * 60 },
    async fetchPage(_cursor, http) {
      const answer = await http.getJson(ats.url);
      const items = ats.itemsOf(answer);
      if (!items) throw new Error("unexpected_answer");
      if (items.length > 0 && !ats.areOurs(items, answer)) throw new Error("wrong_company");
      return { ...readItems(items, ats.mapItem), next: null };
    },
    // Every answer is the whole board.
    closeAfterMissedRuns: 2,
    recorded(_url, now) {
      const answer = ats.recorded(company.slug, now);
      return answer ? Response.json(answer) : new Response(null, { status: 404 });
    },
  };
}

const ownerSchema = z.object({ company_name: z.string() });
const simple = (name: string) => name.trim().toLowerCase();

/** Whether a board that says whose it is says this company. */
export const isNameOf = ({ name }: Company, stated: string) => simple(stated) === simple(name);

/** The same, for ATSs that say it on every job. */
export const everyJobIsFrom = (items: unknown[], company: Company) =>
  items.every((item) => isNameOf(company, ownerSchema.safeParse(item).data?.company_name ?? ""));

/**
 * Whether most of these texts name the company, for ATSs that don't say whose board it is. The name
 * counts as a whole word with its capitals, because it can be a common one, such as "Prima".
 */
export function mostName(texts: string[], { name }: Company) {
  const escaped = name.replace(/[$()*+.?[\\\]^{|}]/g, "\\$&");
  const word = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u");
  return texts.filter((text) => word.test(text)).length > texts.length / 2;
}
