import { ingestRun, source, sourceRun } from "@jobdash/db/schema/ingest";
import { eq, inArray, isNull, max } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import { companyOf, KNOWN_SOURCES } from "../jobs/attribution";
import { fail, ok, type Result } from "../result";
import { byAts, openPostings } from "./shared";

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
    openPostings(db),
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

export const createSources = (deps: Deps, actor: Actor) => ({
  /** Every source we read: its credit, and what its last run found. */
  list: async (): Promise<Result<SourceList, "not_found">> =>
    can(actor.role, "source:read") ? ok(await listSources(deps)) : fail("not_found"),
});
