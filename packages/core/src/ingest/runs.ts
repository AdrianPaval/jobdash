import { ingestRun, source, sourceRun } from "@jobdash/db/schema/ingest";
import { and, eq, gte, inArray, lt, max, ne, or, sql } from "drizzle-orm";
import type { Deps } from "../create-core";
import { insertIf } from "../insert-capped";
import { repairIndex } from "../jobs/search-index";
import { fail, ok, type Result } from "../result";

/** Longer than any run takes, waits included. One that is still going by then has died. */
const RUN_ENDS_WITHIN_MS = 6 * 60 * 60 * 1000;
/** Above this share of invalid items, the source has probably changed (ADR 0016). */
const MAX_INVALID_SHARE = 0.2;

type StartRun = {
  /** The Workflow instance: asking again for the same one gives the same run. */
  instanceId: string;
  trigger: "cron" | "manual";
  /** Every source there is code for. */
  sources: {
    key: string;
    adapter: string;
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

/** Opens a run and says which sources it covers. One at a time, so no source is read twice at once. */
export async function startRun(
  { db, clock }: Deps,
  { instanceId, trigger, sources }: StartRun,
): Promise<Result<StartedRun, "already_running">> {
  const now = new Date(clock.now());
  const cutoff = new Date(clock.now() - RUN_ENDS_WITHIN_MS);
  const isRunning = eq(ingestRun.status, "running");
  await db.batch([
    db
      .insert(source)
      .values(sources.map(({ key, adapter }) => ({ key, adapter })))
      .onConflictDoNothing(),
    db
      .update(ingestRun)
      .set({ status: "failed", finishedAt: now })
      .where(and(isRunning, lt(ingestRun.startedAt, cutoff))),
    insertIf(
      db,
      ingestRun,
      { instanceId, trigger, status: "running", startedAt: now },
      sql`not exists (select 1 from ${ingestRun} where ${or(
        eq(ingestRun.instanceId, instanceId),
        and(isRunning, gte(ingestRun.startedAt, cutoff)),
      )})`,
    ),
  ]);
  const [run] = await db
    .select({ id: ingestRun.id })
    .from(ingestRun)
    .where(eq(ingestRun.instanceId, instanceId));
  if (!run) return fail("already_running");
  const enabled = await db
    .select({ key: source.key, lastPass: max(ingestRun.startedAt) })
    .from(source)
    .leftJoin(sourceRun, eq(sourceRun.sourceKey, source.key))
    .leftJoin(ingestRun, and(eq(ingestRun.id, sourceRun.ingestRunId), ne(ingestRun.id, run.id)))
    .where(
      and(
        eq(source.enabled, true),
        inArray(
          source.key,
          sources.map(({ key }) => key),
        ),
      ),
    )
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

type FinishSource = {
  runId: number;
  sourceKey: string;
  counts: { fetched: number; new: number; updated: number; invalid: number };
  /** Why the source stopped early, as a short code. */
  problem: string | null;
};

/** Records how one source did, and gives its status. */
export async function finishSource(
  { db, clock }: Deps,
  { runId, sourceKey, counts, problem }: FinishSource,
) {
  const [run] = await db
    .select({ startedAt: ingestRun.startedAt })
    .from(ingestRun)
    .where(eq(ingestRun.id, runId));
  if (!run) throw new Error("There is no such run");
  const isDoubtful = counts.invalid > counts.fetched * MAX_INVALID_SHARE;
  const status = problem ? "failed" : isDoubtful ? "degraded" : "ok";
  await db.batch([
    db
      .insert(sourceRun)
      .values({
        ingestRunId: runId,
        sourceKey,
        status,
        ...counts,
        problem: problem ?? (isDoubtful ? "too_many_invalid" : null),
        durationMs: clock.now() - run.startedAt.getTime(),
      })
      .onConflictDoNothing(),
    ...(status === "ok"
      ? [
          db
            .update(source)
            .set({ lastOkRunAt: new Date(clock.now()) })
            .where(eq(source.key, sourceKey)),
        ]
      : []),
  ]);
  return status;
}

/**
 * Closes the run: `ok` when every source was, `failed` when none stored a usable result. It also
 * leaves the search index as it should be, whatever happened before.
 */
export async function finishRun({ db, clock }: Deps, runId: number) {
  const parts = await db
    .select({ status: sourceRun.status })
    .from(sourceRun)
    .where(eq(sourceRun.ingestRunId, runId));
  const status = parts.every((part) => part.status === "ok")
    ? "ok"
    : parts.every((part) => part.status === "failed")
      ? "failed"
      : "partial";
  await db.batch([
    db
      .update(ingestRun)
      .set({ status, finishedAt: new Date(clock.now()) })
      .where(and(eq(ingestRun.id, runId), eq(ingestRun.status, "running"))),
    ...repairIndex(db),
  ]);
  return status;
}
