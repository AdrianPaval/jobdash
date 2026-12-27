import { ingestRun, source, sourceRun } from "@jobdash/db/schema/ingest";
import { posting } from "@jobdash/db/schema/jobs";
import { and, count, desc, eq, inArray, isNull, lte, max, sql } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import { KNOWN_SOURCES, sourceName } from "../jobs/attribution";
import { fail, ok, type Result } from "../result";

const RUNS_SHOWN = 14;

type SourceRun = typeof sourceRun.$inferSelect;

/** One of our sources, as everybody sees it. */
export type SourceSummary = {
  key: string;
  name: string;
  /** Its home page, for the credit. */
  url: string;
  rel: string;
  /** Off when the owner has stopped reading it. */
  isOn: boolean;
  openJobs: number;
  /** Null before its first run. */
  lastRun: (Pick<SourceRun, "status" | "fetched" | "new" | "closed"> & { startedAt: Date }) | null;
};
/** One source's part of its last runs, for the owner. */
export type SourceRuns = {
  key: string;
  name: string;
  runs: (SourceRun & {
    startedAt: Date;
    trigger: (typeof ingestRun.$inferSelect)["trigger"];
  })[];
};

async function listSources({ db }: Deps): Promise<SourceSummary[]> {
  const newest = db
    .select({ id: max(sourceRun.id) })
    .from(sourceRun)
    .groupBy(sourceRun.sourceKey);
  const [switches, open, runs] = await db.batch([
    db.select({ key: source.key, isOn: source.enabled }).from(source),
    db
      .select({ key: posting.sourceKey, jobs: count() })
      .from(posting)
      .where(isNull(posting.closedAt))
      .groupBy(posting.sourceKey),
    db
      .select({
        key: sourceRun.sourceKey,
        status: sourceRun.status,
        fetched: sourceRun.fetched,
        new: sourceRun.new,
        closed: sourceRun.closed,
        startedAt: ingestRun.startedAt,
      })
      .from(sourceRun)
      .innerJoin(ingestRun, eq(ingestRun.id, sourceRun.ingestRunId))
      .where(inArray(sourceRun.id, newest)),
  ]);
  const isOn = new Map(switches.map((row) => [row.key, row.isOn]));
  const openJobs = new Map(open.map((row) => [row.key, row.jobs]));
  const lastRuns = new Map(runs.map(({ key, ...run }) => [key, run]));
  return KNOWN_SOURCES.map((known) => ({
    ...known,
    isOn: isOn.get(known.key) ?? true,
    openJobs: openJobs.get(known.key) ?? 0,
    lastRun: lastRuns.get(known.key) ?? null,
  }));
}

async function listRuns({ db }: Deps): Promise<SourceRuns[]> {
  const ranked = db
    .select({
      id: sourceRun.id,
      place:
        sql<number>`row_number() over (partition by ${sourceRun.sourceKey} order by ${sourceRun.id} desc)`.as(
          "place",
        ),
    })
    .from(sourceRun)
    .as("ranked");
  const rows = await db
    .select({ run: sourceRun, startedAt: ingestRun.startedAt, trigger: ingestRun.trigger })
    .from(sourceRun)
    .innerJoin(ranked, and(eq(ranked.id, sourceRun.id), lte(ranked.place, RUNS_SHOWN)))
    .innerJoin(ingestRun, eq(ingestRun.id, sourceRun.ingestRunId))
    .orderBy(sourceRun.sourceKey, desc(sourceRun.id));
  const bySource = new Map<string, SourceRuns["runs"]>();
  for (const { run, ...rest } of rows) {
    bySource.set(run.sourceKey, [...(bySource.get(run.sourceKey) ?? []), { ...run, ...rest }]);
  }
  return [...bySource].map(([key, runs]) => ({ key, name: sourceName(key), runs }));
}

export const createSources = (deps: Deps, actor: Actor) => ({
  /** Every source we read: its credit, and what its last run found. */
  list: async (): Promise<Result<SourceSummary[], "not_found">> =>
    can(actor.role, "source:read") ? ok(await listSources(deps)) : fail("not_found"),
  /** The last runs of every source that has run. */
  runs: async (): Promise<Result<SourceRuns[], "not_found">> =>
    can(actor.role, "source:manage") ? ok(await listRuns(deps)) : fail("not_found"),
});
