import { ingestRun, source, sourceRun } from "@jobdash/db/schema/ingest";
import { posting } from "@jobdash/db/schema/jobs";
import { and, count, desc, eq, inArray, isNull, lte, max, sql } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import { companyOf, KNOWN_SOURCES, KNOWN_ATS, sourceName, atsOf } from "../jobs/attribution";
import { fail, ok, type Result } from "../result";

const RUNS_SHOWN = 14;

type SourceRun = typeof sourceRun.$inferSelect;

/** How a source is doing, as everybody sees it. */
export type SourceState = {
  key: string;
  /** Of a board: the company. */
  name: string;
  /** Off when the owner has stopped reading it. */
  isOn: boolean;
  openJobs: number;
  /** Null before its first run. */
  lastRun: (Pick<SourceRun, "status" | "fetched" | "new" | "closed"> & { startedAt: Date }) | null;
};
/** A name with the link that credits it. */
type Credited = { key: string; name: string; url: string; rel: string };
/** Every source we read. The boards of companies stand under the ATS that hosts them. */
export type SourceList = {
  feeds: (SourceState & Credited)[];
  /** Only those with a board. */
  ats: (Credited & { boards: SourceState[] })[];
};

/** One source's part of its last runs, for the owner. */
export type SourceRuns = {
  key: string;
  name: string;
  /** A company that was taken off the company list. */
  isRemoved: boolean;
  runs: (SourceRun & {
    startedAt: Date;
    trigger: (typeof ingestRun.$inferSelect)["trigger"];
  })[];
};

/** The runs of every source that has run, in the same groups. */
export type RunList = {
  feeds: SourceRuns[];
  ats: { key: string; name: string; boards: SourceRuns[] }[];
};

/** Boards under the ATS that hosts them, both in the order of their names. */
const byAts = <T extends { key: string; name: string }>(boards: T[]) =>
  KNOWN_ATS.map((ats) => ({
    ...ats,
    boards: boards
      .filter(({ key }) => atsOf(key) === ats.key)
      .sort((a, b) => a.name.localeCompare(b.name, "en")),
  })).filter(({ boards: hosted }) => hosted.length > 0);

async function listSources({ db }: Deps): Promise<SourceList> {
  const newest = db
    .select({ id: max(sourceRun.id) })
    .from(sourceRun)
    .groupBy(sourceRun.sourceKey);
  const [stored, open, runs] = await db.batch([
    db
      .select({ key: source.key, company: source.name, isOn: source.enabled })
      .from(source)
      .where(isNull(source.removedAt)),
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
  const isOn = new Map(stored.map((row) => [row.key, row.isOn]));
  const openJobs = new Map(open.map((row) => [row.key, row.jobs]));
  const lastRuns = new Map(runs.map(({ key, ...run }) => [key, run]));
  const stateOf = (key: string) => ({
    isOn: isOn.get(key) ?? true,
    openJobs: openJobs.get(key) ?? 0,
    lastRun: lastRuns.get(key) ?? null,
  });
  return {
    feeds: KNOWN_SOURCES.map((known) => ({ ...known, ...stateOf(known.key) })),
    ats: byAts(
      stored.map(({ key, company }) => ({
        key,
        name: companyOf({ key, company }),
        ...stateOf(key),
      })),
    ),
  };
}

async function listRuns({ db }: Deps): Promise<RunList> {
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
    .select({
      run: sourceRun,
      startedAt: ingestRun.startedAt,
      trigger: ingestRun.trigger,
      company: source.name,
      removedAt: source.removedAt,
    })
    .from(sourceRun)
    .innerJoin(ranked, and(eq(ranked.id, sourceRun.id), lte(ranked.place, RUNS_SHOWN)))
    .innerJoin(ingestRun, eq(ingestRun.id, sourceRun.ingestRunId))
    .innerJoin(source, eq(source.key, sourceRun.sourceKey))
    .orderBy(sourceRun.sourceKey, desc(sourceRun.id));
  const bySource = new Map<string, SourceRuns>();
  for (const { run, company, removedAt, ...rest } of rows) {
    const key = run.sourceKey;
    const known = bySource.get(key) ?? {
      key,
      name: atsOf(key) ? companyOf({ key, company }) : sourceName({ key, company }),
      isRemoved: removedAt !== null,
      runs: [],
    };
    known.runs.push({ ...run, ...rest });
    bySource.set(key, known);
  }
  const all = [...bySource.values()];
  return { feeds: all.filter(({ key }) => atsOf(key) === null), ats: byAts(all) };
}

export const createSources = (deps: Deps, actor: Actor) => ({
  /** Every source we read: its credit, and what its last run found. */
  list: async (): Promise<Result<SourceList, "not_found">> =>
    can(actor.role, "source:read") ? ok(await listSources(deps)) : fail("not_found"),
  /** The last runs of every source that has run. */
  runs: async (): Promise<Result<RunList, "not_found">> =>
    can(actor.role, "source:manage") ? ok(await listRuns(deps)) : fail("not_found"),
});
