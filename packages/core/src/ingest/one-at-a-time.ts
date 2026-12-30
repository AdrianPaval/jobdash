import type { Db } from "@jobdash/db/client";
import { ingestRun, source } from "@jobdash/db/schema/ingest";
import { and, eq, exists, gte } from "drizzle-orm";

/** Longer than any run takes, waits included. One that is still going by then has died. */
export const RUN_ENDS_WITHIN_MS = 6 * 60 * 60 * 1000;
/** Longer than the Workflow waits before it repeats a part of a purge. */
const PURGE_WORKS_WITHIN_MS = 10 * 60 * 1000;

/** Whether a run is going at this moment. */
export const runIsGoing = (db: Db, now: number) =>
  exists(
    db
      .select({ id: ingestRun.id })
      .from(ingestRun)
      .where(
        and(
          eq(ingestRun.status, "running"),
          gte(ingestRun.startedAt, new Date(now - RUN_ENDS_WITHIN_MS)),
        ),
      ),
  );

/** Whether a purge is at work at this moment. One that waits, or that has died, isn't. */
export const purgeIsGoing = (db: Db, now: number) =>
  exists(
    db
      .select({ key: source.key })
      .from(source)
      .where(gte(source.purgeWorkedAt, new Date(now - PURGE_WORKS_WITHIN_MS))),
  );
