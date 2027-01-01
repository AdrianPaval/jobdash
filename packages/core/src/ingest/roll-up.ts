import type { Db } from "@jobdash/db/client";
import { marketStat, METRICS, SALARY_MARKETS, STAT_SCOPES } from "@jobdash/db/schema/insights";
import { role } from "@jobdash/db/schema/skills";
import { and, between, eq, inArray, lt, sql } from "drizzle-orm";
import type { Deps } from "../create-core";
import { ALL_ROLES, POOL_DAYS, WEEK } from "../insights/metrics";
import { addDays, mondayOf } from "../insights/weeks";

/** Weeks that start before this Monday are kept by the week. The day of 90 days ago is still there. */
export const firstDailyWeek = (today: string) => mondayOf(addDays(today, -POOL_DAYS));

/**
 * Keeps only the Monday of one week (ADR 0025). Its numbers about 90 days and about open jobs stay as they
 * are. New jobs are counted by the day, so the Monday gets the sum of the week first. Repeating it changes
 * nothing, and its statements belong in one batch.
 */
export const rollUpStatements = (db: Db, monday: string) => {
  const sunday = addDays(monday, 6);
  // The key's first columns, so that it finds the week without reading the others.
  const ofAny = [
    inArray(marketStat.scope, [...STAT_SCOPES, ...SALARY_MARKETS]),
    sql`${marketStat.roleId} in (select ${ALL_ROLES} union all select ${role.id} from ${role})`,
  ];
  const newJobs = and(
    eq(marketStat.metric, "new_jobs"),
    ...ofAny,
    between(marketStat.day, monday, sunday),
  );
  return [
    db
      .insert(marketStat)
      .select(
        sql`select 'new_jobs', ${marketStat.scope}, ${marketStat.roleId}, ${monday}, 0, ${WEEK},
          sum(${marketStat.value}), sum(${marketStat.sampleSize}), max(${marketStat.version})
        from ${marketStat} where ${newJobs} group by ${marketStat.scope}, ${marketStat.roleId}`,
      )
      .onConflictDoUpdate({
        target: [
          marketStat.metric,
          marketStat.scope,
          marketStat.roleId,
          marketStat.day,
          marketStat.skillId,
          marketStat.bucket,
        ],
        set: { value: sql`excluded.value`, sampleSize: sql`excluded.sample_size` },
      }),
    db.delete(marketStat).where(and(newJobs, eq(marketStat.bucket, ""))),
    db
      .delete(marketStat)
      .where(
        and(
          inArray(marketStat.metric, [...METRICS]),
          ...ofAny,
          between(marketStat.day, addDays(monday, 1), sunday),
        ),
      ),
  ] as const;
};

/** The weeks that are due, by their Mondays: those that still have another day. */
export async function weeksToRollUp({ db, clock }: Deps) {
  const today = new Date(clock.now()).toISOString().slice(0, 10);
  // Every day with jobs has one of these.
  const days = await db
    .select({ day: marketStat.day })
    .from(marketStat)
    .where(
      and(
        inArray(marketStat.metric, ["pool_size", "open_jobs"]),
        eq(marketStat.scope, "global"),
        eq(marketStat.roleId, ALL_ROLES),
        lt(marketStat.day, firstDailyWeek(today)),
      ),
    );
  return [
    ...new Set(days.filter(({ day }) => day !== mondayOf(day)).map(({ day }) => mondayOf(day))),
  ];
}

export async function rollUpWeek({ db }: Deps, monday: string) {
  await db.batch(rollUpStatements(db, monday));
}
