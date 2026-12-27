import type { Adapter } from "./adapter";
import { boardKey, type Company } from "./company";
import { readItems, type Mapped } from "./read-items";

/** What differs between the systems that host boards. */
type System = {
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
export function boardAdapter(company: Company, system: System): Adapter {
  return {
    key: boardKey(company),
    board: { system: company.ats, company: company.name },
    // One request a day, whoever starts the run (ADR 0019), and three more tries if it fails.
    limits: { requestsPerDay: 4, minutesBetweenRuns: 20 * 60 },
    async fetchPage(_cursor, http) {
      const items = system.itemsOf(await http.getJson(system.url));
      if (!items) throw new Error("unexpected_answer");
      if (items.length > 0 && !system.areOurs(items)) throw new Error("wrong_company");
      return { ...readItems(items, system.mapItem), next: null };
    },
    // Every answer is the whole board.
    closeAfterMissedRuns: 2,
    recorded(_url, now) {
      const answer = system.recorded(company.slug, now);
      return answer ? Response.json(answer) : new Response(null, { status: 404 });
    },
  };
}

/** Whether any of these texts names the company. For systems that don't say whose board it is. */
export const someName = (texts: string[], { name }: Company) =>
  texts.some((text) => text.toLowerCase().includes(name.toLowerCase()));
