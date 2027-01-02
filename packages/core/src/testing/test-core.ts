import { createDb } from "@jobdash/db/client";
import { noModels, type Models } from "../ai/index";
import { createCore, type Deps } from "../create-core";
import { sequentialIds, steppingClock } from "./fakes";

/** The real core on the test's own database and file store, with a clock and IDs it controls. */
export function testCore(
  env: { DB: D1Database; FILES: R2Bucket },
  options: { now?: Date; models?: Models } = {},
) {
  const deps = {
    db: createDb(env.DB),
    files: env.FILES,
    clock: steppingClock(options.now ?? new Date("2026-06-15T10:00:00Z")),
    ids: sequentialIds(),
    models: options.models ?? noModels,
  } satisfies Deps;
  return { ...deps, core: createCore(deps) };
}

export type TestCore = ReturnType<typeof testCore>;
