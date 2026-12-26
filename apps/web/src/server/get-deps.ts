import "server-only";
import { randomIds, systemClock, type Deps } from "@jobdash/core";
import { createDb } from "@jobdash/db/client";
import { getEnv } from "@/env";

/** What the core needs, from the current request's bindings. */
export function getDeps(): Deps {
  const { DB, FILES } = getEnv();
  return { db: createDb(DB), files: FILES, clock: systemClock, ids: randomIds };
}
