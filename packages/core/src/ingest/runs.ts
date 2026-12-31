import { ingestRun, source, sourceRun } from "@jobdash/db/schema/ingest";
import { posting } from "@jobdash/db/schema/jobs";
import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  max,
  ne,
  not,
  notExists,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import type { Deps } from "../create-core";
import { insertIf } from "../insert-capped";
import { repairIndex } from "../jobs/search-index";
import { fail, ok, type Result } from "../result";
import { needsPermission } from "../sources/rules";
import { isBoard, isBoardSql } from "./board-key";
import { closePostings, LIFECYCLE } from "./close-postings";
import { inList } from "../in-list";
import { STALE_AFTER_MS } from "./lifecycle";
import { purgeIsGoing, RUN_ENDS_WITHIN_MS, runIsGoing } from "./one-at-a-time";

type StartRun = {
  /** The Workflow instance: asking again for the same one gives the same run. */
  instanceId: string;
  trigger: "cron" | "manual";
  /**
   * Every source there is code for, and every board of the company list. A board we know that isn't
   * here has been taken off the list.
   */
  sources: {
    key: string;
    adapter: string;
    /** The company, for a board of the company list. */
    name?: string;
    /** The least time from the start of one pass to the next, if the source asks for one. */
    minutesBetweenRuns?: number;
  }[];
};
type StartedRun = {
  runId: number;
  sourceKeys: string[];
  /** Sources left out, because their last pass is too recent. */
  restingKeys: string[];
};

/**
 * Opens a run and says which sources it covers. One at a time, so no source is read twice at once, and
 * never beside a purge: that one is done within minutes, so ask again. A source whose permission isn't
 * recorded is never one of them, whatever its row says (ADR 0019).
 */
export async function startRun(
  { db, clock }: Deps,
  { instanceId, trigger, sources: all }: StartRun,
): Promise<Result<StartedRun, "already_running" | "purging">> {
  const now = new Date(clock.now());
  const cutoff = new Date(clock.now() - RUN_ENDS_WITHIN_MS);
  const sources = all.filter(({ key }) => !needsPermission(key));
  const keys = sources.map(({ key }) => key);
  await db.batch([
    db
      .update(source)
      .set({ removedAt: now })
      .where(
        and(
          isBoardSql(source.key),
          isNull(source.removedAt),
          notInArray(source.key, inList(keys)),
          // No company at all is a list that couldn't be read, not a hundred decisions.
          keys.some(isBoard) ? undefined : sql`false`,
        ),
      ),
    // One statement each, because one for all would have too many parameters.
    ...sources.map(({ key, adapter, name = null }) =>
      db
        .insert(source)
        .values({ key, adapter, name })
        .onConflictDoUpdate({ target: source.key, set: { name, removedAt: null } }),
    ),
    db
      .update(ingestRun)
      .set({ status: "failed", finishedAt: now })
      .where(and(eq(ingestRun.status, "running"), lt(ingestRun.startedAt, cutoff))),
    insertIf(
      db,
      ingestRun,
      { instanceId, trigger, status: "running", startedAt: now },
      sql`${and(
        notExists(
          db
            .select({ id: ingestRun.id })
            .from(ingestRun)
            .where(eq(ingestRun.instanceId, instanceId)),
        ),
        not(runIsGoing(db, clock.now())),
        not(purgeIsGoing(db, clock.now())),
      )}`,
    ),
  ]);
  const [run] = await db
    .select({ id: ingestRun.id })
    .from(ingestRun)
    .where(eq(ingestRun.instanceId, instanceId));
  if (!run) {
    const [running] = await db
      .select({ id: ingestRun.id })
      .from(ingestRun)
      .where(runIsGoing(db, clock.now()))
      .limit(1);
    return fail(running ? "already_running" : "purging");
  }
  const enabled = await db
    .select({ key: source.key, lastPass: max(ingestRun.startedAt) })
    .from(source)
    .leftJoin(sourceRun, eq(sourceRun.sourceKey, source.key))
    .leftJoin(ingestRun, and(eq(ingestRun.id, sourceRun.ingestRunId), ne(ingestRun.id, run.id)))
    .where(and(eq(source.enabled, true), inArray(source.key, inList(keys))))
    .groupBy(source.key);
  const isResting = ({ key, lastPass }: (typeof enabled)[number]) => {
    const minutes = sources.find((one) => one.key === key)?.minutesBetweenRuns ?? 0;
    return lastPass !== null && clock.now() - lastPass.getTime() < minutes * 60_000;
  };
  return ok({
    runId: run.id,
    sourceKeys: enabled.filter((one) => !isResting(one)).map(({ key }) => key),
    restingKeys: enabled.filter(isResting).map(({ key }) => key),
  });
}

/** Counts one request against the source's day (UTC). False when the day's budget is spent. */
export async function takeRequest(
  { db, clock }: Deps,
  { sourceKey, perDay }: { sourceKey: string; perDay: number },
) {
  const day = new Date(clock.now()).toISOString().slice(0, 10);
  const { requestDay, requestCount } = source;
  const usedToday = sql`(case when ${requestDay} = ${day} then ${requestCount} else 0 end)`;
  const { meta } = await db
    .update(source)
    .set({ requestDay: day, requestCount: sql`${usedToday} + 1` })
    .where(and(eq(source.key, sourceKey), sql`${usedToday} < ${perDay}`));
  return meta.changes === 1;
}

/**
 * Closes the run: `ok` when every source was and the insights were worked out, `failed` when no source
 * stored a usable result. It also
 * leaves the search index as it should be, whatever happened before. At the sources that weren't part
 * of it, it closes what has expired or gone stale, and everything a company had that was taken off the
 * list.
 */
export async function finishRun(
  { db, clock }: Deps,
  runId: number,
  { isAggregated } = { isAggregated: true },
) {
  const parts = await db
    .select({ sourceKey: sourceRun.sourceKey, status: sourceRun.status })
    .from(sourceRun)
    .where(eq(sourceRun.ingestRunId, runId));
  const now = clock.now();
  const unread = await db
    .select({ ...LIFECYCLE, removedAt: source.removedAt })
    .from(posting)
    .innerJoin(source, eq(source.key, posting.sourceKey))
    .where(
      and(
        isNull(posting.closedAt),
        notInArray(posting.sourceKey, inList(parts.map((part) => part.sourceKey))),
        or(
          lte(posting.expiresAt, new Date(now)),
          lte(posting.lastSeenAt, new Date(now - STALE_AFTER_MS)),
          isNotNull(source.removedAt),
        ),
      ),
    );
  const { statements } = closePostings(
    db,
    unread,
    // "Stale": we stopped looking, and the employer closed nothing (ADR 0025).
    ({ removedAt }) => ({ isSeen: false, saidClosed: removedAt && "stale" }),
    { now, isOk: false, closeAfterMissedRuns: null },
  );
  const read = parts.every((part) => part.status === "ok")
    ? "ok"
    : parts.every((part) => part.status === "failed")
      ? "failed"
      : "partial";
  const status = read === "ok" && !isAggregated ? "partial" : read;
  await db.batch([
    db
      .update(ingestRun)
      .set({ status, finishedAt: new Date(now) })
      .where(and(eq(ingestRun.id, runId), eq(ingestRun.status, "running"))),
    ...statements,
    ...repairIndex(db),
  ]);
  return status;
}
