import type { Db } from "@jobdash/db/client";
import { ingestRun, sourceRun } from "@jobdash/db/schema/ingest";
import { marketDay, marketStat, SALARY_MARKETS, STAT_SCOPES } from "@jobdash/db/schema/insights";
import { job, jobSkill, posting } from "@jobdash/db/schema/jobs";
import { role, skill } from "@jobdash/db/schema/skills";
import { and, eq, gte, inArray, isNotNull, min, sql, type SQL } from "drizzle-orm";
import type { Deps } from "../create-core";
import {
  ALL_ROLES,
  METRIC_VERSIONS,
  POOL_DAYS,
  SCOPES,
  TOP_SKILLS,
  type Metric,
  type SalaryMarket,
  type StatScope,
} from "../insights/metrics";
import { CATEGORY_FACTOR, IMPORTANCE_WEIGHT } from "../scoring/config";

const DAY = 24 * 60 * 60 * 1000;
const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);

/** `CASE` over a table of the scoring config, so that SQL and the job match weigh the same. */
const weighed = (column: SQL, weights: Record<string, number>) =>
  sql`case ${column} ${sql.join(
    Object.entries(weights).map(([name, weight]) => sql.raw(`when '${name}' then ${weight}`)),
    sql` `,
  )} end`;

/** Everything written here is a code or a number of our own, so it needs no parameter. */
const text = (value: string) => sql.raw(`'${value}'`);
const number = (value: number) => sql.raw(String(value));

/**
 * The jobs of one scope that a day's numbers are about (ADR 0025): first seen in the 90 days up to and
 * including it, open or closed. A job whose skills aren't read yet would count as asking for nothing. The
 * jobs of one requisition have the same title, and so the same role: it counts once for that one, and once
 * for all of them together.
 */
const poolOf = (day: string, scope: StatScope) => {
  const end = Date.parse(day) + DAY;
  return sql`pool as materialized (
    select ${job.id} as job_id, ${job.skillsStatus} = 'done' as is_done,
      min(${job.id}) over same as requisition, max(${job.roleId}) over same as role_id,
      count(*) over same = 1 as is_only
    from ${job}
    where ${job.firstSeenAt} >= ${number(end - POOL_DAYS * DAY)} and ${job.firstSeenAt} < ${number(end)}
      and ${job.skillsStatus} <> 'pending'
      ${inScope(scope)}
    window same as (partition by ${job.requisitionKey})
  ),
  sized as (
    select role_id, count(distinct requisition) as size from pool where role_id is not null group by role_id
    union all
    select ${number(ALL_ROLES)}, count(distinct requisition) from pool having count(*) > 0
  )`;
};

const poolSize = (day: string, scope: StatScope) =>
  sql`with ${poolOf(day, scope)}
    select 'pool_size', ${text(scope)}, role_id, ${text(day)}, 0, '', size, size, ${number(METRIC_VERSIONS.pool_size)}
    from sized`;

const inScope = (scope: StatScope) => {
  const { remote, italy } = SCOPES[scope];
  return sql`${remote ? sql`and ${job.isRemote} = 1` : sql``} ${italy ? sql`and ${job.italyEligible} = 1` : sql``}`;
};

/** One row for each role, and one for all of them, from a table `counted` of requisitions. */
const countOf = (metric: "new_jobs" | "open_jobs", day: string, scope: StatScope) =>
  sql`select ${text(metric)}, ${text(scope)}, role_id, ${text(day)}, 0, '', size, size, ${number(METRIC_VERSIONS[metric])}
    from (
      select role_id, count(*) as size from counted where role_id is not null group by role_id
      union all
      select ${number(ALL_ROLES)}, count(*) from counted having count(*) > 0
    )`;

/**
 * The requisitions first seen on one day, whatever is known of their skills. One that had a job in the 90
 * days before is the same opening in another city, or posted again. What a new source already listed has no
 * true start date, so it isn't new.
 */
const newJobs = (day: string, scope: StatScope) => {
  const start = Date.parse(day);
  const isBacklog = sql`(select ${posting.isBacklog} from ${posting} where ${posting.jobId} = ${job.id}
    order by ${posting.firstSeenAt}, ${posting.id} limit 1)`;
  return sql`with counted as materialized (
    select max(${job.roleId}) as role_id from ${job}
    where ${job.firstSeenAt} >= ${number(start - POOL_DAYS * DAY)} and ${job.firstSeenAt} < ${number(start + DAY)}
      ${inScope(scope)}
    group by ${job.requisitionKey}
    having min(${job.firstSeenAt}) >= ${number(start)}
      and max(case when ${job.firstSeenAt} >= ${number(start)} then ${isBacklog} else 0 end) = 0
  ) ${countOf("new_jobs", day, scope)}`;
};

/** The requisitions that were still open at the end of one day, however old. */
const openJobs = (day: string, scope: StatScope) => {
  const end = number(Date.parse(day) + DAY);
  return sql`with counted as materialized (
    select max(${job.roleId}) as role_id from ${job}
    where ${job.firstSeenAt} < ${end} and (${job.closedAt} is null or ${job.closedAt} >= ${end})
      ${inScope(scope)}
    group by ${job.requisitionKey}
  ) ${countOf("open_jobs", day, scope)}`;
};

/** The three numbers of each skill, in one statement, so that they are about the same 50 skills. */
const skillStats = (day: string, scope: StatScope) =>
  sql`with ${poolOf(day, scope)},
  mentioned as (
    select pool.requisition, pool.role_id, pool.is_only, pool.is_done, ${jobSkill.skillId} as skill_id,
      ${weighed(sql`${jobSkill.importance}`, IMPORTANCE_WEIGHT)} as weight,
      pool.is_done and ${jobSkill.importance} = 'required' as is_required
    from pool inner join ${jobSkill} on ${jobSkill.jobId} = pool.job_id
  ),
  -- One row for each skill of a requisition, at its highest importance. Nearly all have one job, and
  -- leaving those out of the grouping makes the whole statement three times as fast.
  asked as (
    select role_id, skill_id, weight, is_done, is_required from mentioned where is_only
    union all
    select role_id, skill_id, max(weight), max(is_done), max(is_required)
    from mentioned where not is_only group by requisition, skill_id
  ),
  by_role as materialized (
    select role_id, skill_id, sum(weight) as weight, count(*) as mentions,
      sum(is_done) as done, sum(is_required) as required
    from asked group by skill_id, role_id
  ),
  counted as (
    select * from by_role where role_id is not null
    union all
    select ${number(ALL_ROLES)}, skill_id, sum(weight), sum(mentions), sum(done), sum(required)
    from by_role group by skill_id
  ),
  valued as (
    select counted.*, sized.size,
      1.0 * counted.weight / sized.size * ${weighed(sql`${skill.category}`, CATEGORY_FACTOR)} as demand
    from counted
    inner join sized on sized.role_id = counted.role_id
    inner join ${skill} on ${skill.id} = counted.skill_id
  ),
  ranked as (
    select *, row_number() over (partition by role_id order by demand desc, mentions desc, skill_id) as rank
    from valued
  ),
  top as materialized (select * from ranked where rank <= ${number(TOP_SKILLS)})
  select 'skill_demand', ${text(scope)}, role_id, ${text(day)}, skill_id, '', demand, size, ${number(METRIC_VERSIONS.skill_demand)}
  from top
  union all
  select 'skill_share', ${text(scope)}, role_id, ${text(day)}, skill_id, '', 1.0 * mentions / size, size, ${number(METRIC_VERSIONS.skill_share)}
  from top
  union all
  select 'skill_required_share', ${text(scope)}, role_id, ${text(day)}, skill_id, '', 1.0 * required / done, done, ${number(METRIC_VERSIONS.skill_required_share)}
  from top where done > 0`;

/** Amounts of this source have no currency or period, so they never count (ADR 0025). */
const UNCLEAR_SALARIES = "remoteok";

/**
 * What the requisitions of both salary markets pay, one row for each role and one for all of them. One in
 * several cities has one salary: the middle of its range, and the average of the cities when they differ.
 * Jobs that aren't open to Italy are in neither market, and nor is what they pay.
 */
const paidIn = (day: string) => {
  const end = Date.parse(day) + DAY;
  const isInItaly = sql`exists (select 1 from ${posting} where ${posting.jobId} = ${job.id} and ${posting.country} = 'IT')`;
  const [min, max] = [posting.salaryAnnualEurMin, posting.salaryAnnualEurMax];
  return sql`requisitions as materialized (
    select max(${job.roleId}) as role_id, max(${isInItaly}) as is_in_italy,
      avg(case when ${posting.sourceKey} <> ${text(UNCLEAR_SALARIES)}
        then (coalesce(${min}, ${max}) + coalesce(${max}, ${min})) / 2.0 end) as salary
    from ${job} left join ${posting} on ${posting.id} = ${job.representativePostingId}
    where ${job.firstSeenAt} >= ${number(end - POOL_DAYS * DAY)} and ${job.firstSeenAt} < ${number(end)}
      and ${job.italyEligible} = 1
    group by ${job.requisitionKey}
  ),
  paid as (
    select case when is_in_italy then 'italy_based' else 'remote_italy' end as market, role_id, salary
    from requisitions where role_id is not null
    union all
    select case when is_in_italy then 'italy_based' else 'remote_italy' end, ${number(ALL_ROLES)}, salary
    from requisitions
  )`;
};

/** Between two salaries, a percentile lies as far along as its share says. */
const salaryPercentiles = (day: string) =>
  sql`with ${paidIn(day)},
  placed as (
    select market, role_id, salary,
      row_number() over (partition by market, role_id order by salary) - 1 as place,
      count(*) over (partition by market, role_id) - 1 as last
    from paid where salary is not null
  ),
  wanted(metric, share, version) as (values
    ('salary_p25', 0.25, ${number(METRIC_VERSIONS.salary_p25)}),
    ('salary_p50', 0.5, ${number(METRIC_VERSIONS.salary_p50)}),
    ('salary_p75', 0.75, ${number(METRIC_VERSIONS.salary_p75)})
  )
  select metric, market, role_id, ${text(day)}, 0, '',
    sum(salary * max(0, 1 - abs(place - share * last))), last + 1, version
  from placed cross join wanted group by metric, market, role_id`;

const salaryShares = (day: string) =>
  sql`with ${paidIn(day)}
  select 'salary_disclosed_share', market, role_id, ${text(day)}, 0, '', avg(salary is not null), count(*),
    ${number(METRIC_VERSIONS.salary_disclosed_share)}
  from paid group by market, role_id`;

const SALARY_METRICS: Metric[] = [
  "salary_p25",
  "salary_p50",
  "salary_p75",
  "salary_disclosed_share",
];

/** Every role, so that the key finds a day's rows without reading the other days'. */
const anyRole = sql`${marketStat.roleId} in (select ${number(ALL_ROLES)} union all select ${role.id} from ${role})`;

const forget = (db: Db, metrics: Metric[], day: string, scope: StatScope | SalaryMarket) =>
  db
    .delete(marketStat)
    .where(
      and(
        inArray(marketStat.metric, metrics),
        eq(marketStat.scope, scope),
        anyRole,
        eq(marketStat.day, day),
      ),
    );

/** Apart, because of a day that is kept by the week only this is all that counts. */
export const newJobsStatements = (db: Db, day: string, scope: StatScope) =>
  [
    forget(db, ["new_jobs"], day, scope),
    db.insert(marketStat).select(newJobs(day, scope)),
  ] as const;

/** Replaces the numbers of one day in one scope. */
export const scopeStatements = (db: Db, day: string, scope: StatScope) =>
  [
    forget(db, ["pool_size", "open_jobs"], day, scope),
    db.insert(marketStat).select(poolSize(day, scope)),
    db.insert(marketStat).select(openJobs(day, scope)),
    ...newJobsStatements(db, day, scope),
    forget(db, ["skill_demand", "skill_share", "skill_required_share"], day, scope),
    db.insert(marketStat).select(skillStats(day, scope)),
  ] as const;

/** Replaces what one day says about salaries, in both markets. */
export const salaryStatements = (db: Db, day: string) =>
  [
    ...SALARY_MARKETS.map((market) => forget(db, SALARY_METRICS, day, market)),
    db.insert(marketStat).select(salaryPercentiles(day)),
    db.insert(marketStat).select(salaryShares(day)),
  ] as const;

/** As each day stores them. */
export const VERSIONS = JSON.stringify(METRIC_VERSIONS);

/** Marks a day as being worked on. Until it is closed, readers stay with the last complete one. */
export const openDayStatement = (db: Db, day: string) => {
  const start = Date.parse(day);
  // What each source's last run of that day said.
  const degraded = sql`(select json_group_array(source_key) from (
    select ${sourceRun.sourceKey} as source_key, ${sourceRun.status} as status, max(${sourceRun.id})
    from ${sourceRun} inner join ${ingestRun} on ${ingestRun.id} = ${sourceRun.ingestRunId}
    where ${ingestRun.startedAt} >= ${number(start)} and ${ingestRun.startedAt} < ${number(start + DAY)}
    group by ${sourceRun.sourceKey} order by 1
  ) where status <> 'ok')`;
  const values = {
    completedAt: null,
    degradedSources: degraded,
    metricVersions: VERSIONS,
  };
  return db
    .insert(marketDay)
    .values({ day, ...values })
    .onConflictDoUpdate({ target: marketDay.day, set: values });
};

export const closeDayStatement = (db: Db, day: string, now: Date) =>
  db.update(marketDay).set({ completedAt: now }).where(eq(marketDay.day, day));

/**
 * The days to work out, oldest first: today, and every day of the last 90 that isn't complete, or that was
 * worked out with another definition of a metric, from the first one we saw a job on. So the first run fills
 * in the past, and the next one a day that failed.
 */
export async function daysToAggregate({ db, clock }: Deps) {
  const today = dayOf(clock.now());
  const start = Date.parse(today) - (POOL_DAYS - 1) * DAY;
  const [[seen], complete] = await Promise.all([
    db
      .select({ first: min(job.firstSeenAt) })
      .from(job)
      .where(gte(job.firstSeenAt, new Date(start))),
    db
      .select({ day: marketDay.day })
      .from(marketDay)
      .where(
        and(
          gte(marketDay.day, dayOf(start)),
          isNotNull(marketDay.completedAt),
          eq(marketDay.metricVersions, VERSIONS),
        ),
      ),
  ]);
  const done = new Set(complete.map(({ day }) => day));
  const days = [];
  const first = seen?.first?.getTime() ?? clock.now();
  for (let day = Date.parse(dayOf(first)); day < Date.parse(today); day += DAY)
    if (!done.has(dayOf(day))) days.push(dayOf(day));
  return [...days, today];
}

export const openDay = async ({ db }: Deps, day: string) => {
  await openDayStatement(db, day);
};

/** One step of `aggregate(day)`: everything about one scope, in one batch. */
export const aggregateScope = async (
  { db }: Deps,
  { day, scope }: { day: string; scope: StatScope },
) => {
  await db.batch(scopeStatements(db, day, scope));
};

/** The step of `aggregate(day)` about salaries, in one batch. */
export const aggregateSalaries = async ({ db }: Deps, day: string) => {
  const [first, ...others] = salaryStatements(db, day);
  if (first) await db.batch([first, ...others]);
};

export const closeDay = async ({ db, clock }: Deps, day: string) => {
  await closeDayStatement(db, day, new Date(clock.now()));
};

/** Every number of one day, as of its end. Repeating it gives the same rows. */
export async function aggregate(deps: Deps, day: string) {
  await openDay(deps, day);
  for (const scope of STAT_SCOPES) await aggregateScope(deps, { day, scope });
  await aggregateSalaries(deps, day);
  await closeDay(deps, day);
}
