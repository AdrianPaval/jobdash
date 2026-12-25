import type { Db } from "@jobdash/db/client";
import { checkHealth } from "./health/index";

export type Deps = { db: Db };

/** Build one per request (web) or per Workflow step (ingest). */
export function createCore({ db }: Deps) {
  return {
    system: () => ({
      health: () => checkHealth(db),
    }),
  };
}

export type Core = ReturnType<typeof createCore>;
