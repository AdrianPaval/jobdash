import type { Db } from "@jobdash/db/client";
import { checkHealth } from "./health/index";

export type Deps = { db: Db; files: R2Bucket };

/** Build one per request (web) or per Workflow step (ingest). */
export function createCore(deps: Deps) {
  return {
    system: () => ({
      health: () => checkHealth(deps),
    }),
  };
}

export type Core = ReturnType<typeof createCore>;
