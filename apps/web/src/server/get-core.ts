import "server-only";
import { createCore } from "@jobdash/core";
import { createDb } from "@jobdash/db/client";
import { getEnv } from "@/env";

/** Builds the core for the current request. */
export function getCore() {
  const { DB, FILES } = getEnv();
  return createCore({ db: createDb(DB), files: FILES });
}
