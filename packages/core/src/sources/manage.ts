import type { Db } from "@jobdash/db/client";
import { ingestRun, source, sourceRun } from "@jobdash/db/schema/ingest";
import { and, desc, eq, isNull, lte, sql } from "drizzle-orm";
import { can, isFresh, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import { atsOf, companyOf, KNOWN_SOURCES, sourceName } from "../jobs/attribution";
import { fail, ok, type Result } from "../result";
import { budgetOf, needsPermission, SOURCES_ON_PERMISSION } from "./rules";
import type { PurgeSource, SourceSwitch } from "./schemas";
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
  /** Whether we have ever read it, so that there can be something to purge. */
  isStored: boolean;
  /** The owner asked for everything we have from it to be deleted, and that isn't done yet. */
  isPurging: boolean;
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

/** What the owner's page calls a source, and what they type to purge it. */
function nameOf(key: string, company: string | null) {
  const waiting = SOURCES_ON_PERMISSION.find((one) => one.key === key);
  return waiting?.name ?? (atsOf(key) ? companyOf : sourceName)({ key, company });
}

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
  const stateOf = (key: string): ManagedSource => {
    const row = rows.get(key);
    const isLocked = needsPermission(key);
    return {
      key,
      name: nameOf(key, row?.name ?? null),
      isOn: !isLocked && (row?.enabled ?? true),
      needsPermission: isLocked,
      isRemoved: Boolean(row?.removedAt),
      isStored: row !== undefined,
      isPurging: Boolean(row?.purgeRequestedAt),
      openJobs: openJobs.get(key) ?? 0,
      requests: {
        used: row?.requestDay === today ? row.requestCount : 0,
        perDay: budgetOf(key),
      },
      runs: runsOf.get(key) ?? [],
    };
  };
  // Those we have code for come first, then any left from before, then those that wait.
  const feeds = new Set(
    [
      ...KNOWN_SOURCES,
      ...stored.filter(({ key }) => atsOf(key) === null),
      ...SOURCES_ON_PERMISSION,
    ].map(({ key }) => key),
  );
  return {
    feeds: [...feeds].map(stateOf),
    ats: byAts(stored.filter(({ key }) => atsOf(key) !== null).map(({ key }) => stateOf(key))).map(
      ({ key, name, boards }) => ({ key, name, boards }),
    ),
  };
}

/** The owner's side of the sources. */
export const createSourceAdmin = (deps: Deps, actor: Actor) => {
  const mayManage = can(actor.role, "source:manage");
  const { db, clock } = deps;
  return {
    /** Every source, how it is doing, and its last runs. */
    list: async (): Promise<Result<ManagedSources, "not_found">> =>
      mayManage ? ok(await listManaged(deps)) : fail("not_found"),

    /** Whether the next runs read a source. A run that has started already goes on. */
    setEnabled: async ({
      key,
      isOn,
    }: SourceSwitch): Promise<Result<void, "not_found" | "needs_permission" | "purging">> => {
      if (!mayManage) return fail("not_found");
      if (needsPermission(key)) return fail("needs_permission");
      // Until it is purged it stays off. The statement checks that, because a purge may begin now.
      const isFree = isNull(source.purgeRequestedAt);
      const { meta } = KNOWN_SOURCES.some((known) => known.key === key)
        ? // It has no row before its first run.
          await db
            .insert(source)
            .values({ key, adapter: key, enabled: isOn })
            .onConflictDoUpdate({
              target: source.key,
              set: { enabled: isOn },
              setWhere: isFree,
            })
        : await db
            .update(source)
            .set({ enabled: isOn })
            .where(and(eq(source.key, key), isFree));
      if (meta.changes > 0) return ok(undefined);
      const [known] = await db.select({ key: source.key }).from(source).where(eq(source.key, key));
      return fail(known ? "purging" : "not_found");
    },

    /**
     * Switches a source off and marks it, for the ingest Worker to delete everything we have from it
     * (ADR 0019). Asked twice, it is done once.
     */
    purge: async ({
      key,
      name,
    }: PurgeSource): Promise<Result<void, "not_found" | "sign_in_again" | "wrong_name">> => {
      if (!mayManage) return fail("not_found");
      if (!isFresh(actor, clock)) return fail("sign_in_again");
      const [row] = await db
        .select({ company: source.name })
        .from(source)
        .where(eq(source.key, key));
      if (!row) return fail("not_found");
      const plain = (text: string) => text.trim().toLowerCase();
      if (plain(name) !== plain(nameOf(key, row.company))) return fail("wrong_name");
      await db
        .update(source)
        .set({
          enabled: false,
          purgeRequestedAt: sql`coalesce(${source.purgeRequestedAt}, ${clock.now()})`,
        })
        .where(eq(source.key, key));
      return ok(undefined);
    },
  };
};
