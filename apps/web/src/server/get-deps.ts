import "server-only";
import { noModels, randomIds, systemClock, type Deps } from "@jobdash/core";
import { createDb } from "@jobdash/db/client";
import { getEnv } from "@/env";

/** What the core needs, from the current request's bindings. */
export function getDeps(): Deps {
  const { DB, FILES } = getEnv();
  // No AI feature for users yet (issue #31): the web Worker holds no provider's key.
  const models = noModels;
  return { db: createDb(DB), files: FILES, clock: systemClock, ids: randomIds, models };
}
