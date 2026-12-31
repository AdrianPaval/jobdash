import { BOARD_REQUESTS_PER_DAY } from "@jobdash/core";
import type { Adapter } from "./adapter";
import { boardKey, type Company } from "./company";
import { readItems, type Mapped } from "./read-items";

/** What differs between the ATSs. */
type Ats = {
  /** The whole board, in one answer. */
  url: string;
  /** Its jobs, or null when the answer isn't a whole board. */
  itemsOf: (answer: unknown) => unknown[] | null;
  /** Whether these jobs, one or more, are the company's: a slug can pass to another one. */
  areOurs: (items: unknown[]) => boolean;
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
      const items = ats.itemsOf(await http.getJson(ats.url));
      if (!items) throw new Error("unexpected_answer");
      if (items.length > 0 && !ats.areOurs(items)) throw new Error("wrong_company");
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

/**
 * Whether most of these texts name the company, for ATSs that don't say whose board it is. The name
 * counts as a whole word with its capitals, because it can be a common one, such as "Prima".
 */
export function mostName(texts: string[], { name }: Company) {
  const escaped = name.replace(/[$()*+.?[\\\]^{|}]/g, "\\$&");
  const word = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u");
  return texts.filter((text) => word.test(text)).length > texts.length / 2;
}
