import type { Db } from "@jobdash/db/client";
import { ingestRun, source, sourceRun } from "@jobdash/db/schema/ingest";
import { and, desc, eq, lte, sql } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import { atsOf, companyOf, KNOWN_SOURCES, sourceName } from "../jobs/attribution";
import { fail, ok, type Result } from "../result";
import { budgetOf, needsPermission, SOURCES_ON_PERMISSION } from "./rules";
import type { SourceSwitch } from "./schemas";
import { byAts, openPostings } from "./shared";

const RUNS_SHOWN = 14;

type SourceRun = typeof sourceRun.$inferSelect & {
  startedAt: Date;
  trigger: (typeof ingestRun.$inferSelect)["trigger"];
};

/** A source as the owner sees it. */
export type ManagedSource = {
  key: string;
  /** Of a board: the company. */
  name: string;
  /** Whether the next run reads it. */
  isOn: boolean;
  /** Its terms ask for a written permission that we don't have (ADR 0019). */
  needsPermission: boolean;
  /** A company that was taken off the company list. */
  isRemoved: boolean;
  openJobs: number;
  /** Of today (UTC). `perDay` is null when there is no code for the source any more. */
  requests: { used: number; perDay: number | null };
  /** The last ones, the newest first. */
  runs: SourceRun[];
};
/** Every source, those we may not read yet included. Boards stand under the ATS that hosts them. */
export type ManagedSources = {
  feeds: ManagedSource[];
  ats: { key: string; name: string; boards: ManagedSource[] }[];
};

function lastRuns(db: Db) {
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
  return db
    .select({ run: sourceRun, startedAt: ingestRun.startedAt, trigger: ingestRun.trigger })
    .from(sourceRun)
    .innerJoin(ranked, and(eq(ranked.id, sourceRun.id), lte(ranked.place, RUNS_SHOWN)))
    .innerJoin(ingestRun, eq(ingestRun.id, sourceRun.ingestRunId))
    .orderBy(sourceRun.sourceKey, desc(sourceRun.id));
}

async function listManaged({ db, clock }: Deps): Promise<ManagedSources> {
  const [stored, open, runs] = await db.batch([
    db.select().from(source).orderBy(source.key),
    openPostings(db),
    lastRuns(db),
  ]);
  const rows = new Map(stored.map((row) => [row.key, row]));
  const openJobs = new Map(open.map(({ key, jobs }) => [key, jobs]));
  const runsOf = Map.groupBy(
    runs.map(({ run, ...rest }) => ({ ...run, ...rest })),
    ({ sourceKey }) => sourceKey,
  );
  const today = new Date(clock.now()).toISOString().slice(0, 10);
  const stateOf = (key: string, name: string): ManagedSource => {
    const row = rows.get(key);
    const isLocked = needsPermission(key);
    return {
      key,
      name,
      isOn: !isLocked && (row?.enabled ?? true),
      needsPermission: isLocked,
      isRemoved: Boolean(row?.removedAt),
      openJobs: openJobs.get(key) ?? 0,
      requests: {
        used: row?.requestDay === today ? row.requestCount : 0,
        perDay: budgetOf(key),
      },
      runs: runsOf.get(key) ?? [],
    };
  };
  // Those we have code for come first, then any left from before, then those that wait.
  const feeds = new Map(
    [
      ...KNOWN_SOURCES,
      ...stored
        .filter(({ key }) => atsOf(key) === null)
        .map(({ key }) => ({ key, name: sourceName({ key, company: null }) })),
      ...SOURCES_ON_PERMISSION,
    ].map(({ key, name }) => [key, name]),
  );
  return {
    feeds: [...feeds].map(([key, name]) => stateOf(key, name)),
    ats: byAts(
      stored
        .filter(({ key }) => atsOf(key) !== null)
        .map(({ key, name }) => stateOf(key, companyOf({ key, company: name }))),
    ).map(({ key, name, boards }) => ({ key, name, boards })),
  };
}

/** The owner's side of the sources. */
export const createSourceAdmin = (deps: Deps, actor: Actor) => {
  const mayManage = can(actor.role, "source:manage");
  const { db } = deps;
  return {
    /** Every source, how it is doing, and its last runs. */
    list: async (): Promise<Result<ManagedSources, "not_found">> =>
      mayManage ? ok(await listManaged(deps)) : fail("not_found"),

    /** Whether the next runs read a source. A run that has started already goes on. */
    setEnabled: async ({
      key,
      isOn,
    }: SourceSwitch): Promise<Result<void, "not_found" | "needs_permission">> => {
      if (!mayManage) return fail("not_found");
      if (needsPermission(key)) return fail("needs_permission");
      if (KNOWN_SOURCES.some((known) => known.key === key))
        // It has no row before its first run.
        await db
          .insert(source)
          .values({ key, adapter: key, enabled: isOn })
          .onConflictDoUpdate({ target: source.key, set: { enabled: isOn } });
      else {
        const { meta } = await db.update(source).set({ enabled: isOn }).where(eq(source.key, key));
        if (meta.changes === 0) return fail("not_found");
      }
      return ok(undefined);
    },
  };
};
