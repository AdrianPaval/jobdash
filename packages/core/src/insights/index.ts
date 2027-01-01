import type { Db } from "@jobdash/db/client";
import { marketDay, marketStat, SALARY_MARKETS, STAT_SCOPES } from "@jobdash/db/schema/insights";
import { role, skill } from "@jobdash/db/schema/skills";
import { and, asc, desc, eq, inArray, isNotNull, isNull, max, min, sql } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import type { Scope } from "../account/scope";
import type { Deps } from "../create-core";
import type { CvProfile } from "../cv/profile";
import { italianLabel, type Label } from "../labels";
import { fail, ok, type Result } from "../result";
import { MIN_SAMPLE } from "../scoring/config";
import { fitOf, type Fit } from "../scoring/fit";
import { ALL_ROLES, POOL_DAYS, SCOPES, type SalaryMarket, type StatScope } from "./metrics";
import { readChanges, readTrends, type Changes, type Trends, type TrendSpan } from "./trends";

export type { Change, Changes, Gap, Trend, Trends, TrendSpan, TrendWeek } from "./trends";

/** A number, or how many it would have been worked out from when those are too few to show it. */
export type Measured =
  { status: "ok"; value: number; n: number } | { status: "insufficient"; n: number };

export type MarketRole = {
  id: number;
  label: Label;
  /** How many requisitions the chosen scope has for it. */
  jobs: number;
};
export type MarketSkill = {
  id: number;
  label: Label;
  /** How much it counts in market fit: its share, weighed by importance and category (ADR 0020). */
  demand: number;
  /** Of the jobs, how many ask for it, from 0 to 1. */
  share: number;
  /** Of the jobs that ask for it, how many require it. */
  required: Measured;
  isOnCv: boolean;
};
/** What a role's jobs of one salary market pay, in euros a year before tax. */
export type MarketSalary = {
  market: SalaryMarket;
  /** The middle half of the salaries, and the one in the middle. `n` is how many were stated. */
  range:
    | { status: "ok"; p25: number; p50: number; p75: number; n: number }
    | { status: "insufficient"; n: number };
  /** How many of the market's jobs state a salary, from 0 to 1. `n` is all of those jobs. */
  disclosed: Measured;
};
export type MarketInsights = {
  /** The last day whose numbers are complete, YYYY-MM-DD. */
  asOf: string;
  /** The first day we have numbers of. Null once they cover the whole 90 days. */
  since: string | null;
  /** Null is all tech roles together. */
  role: MarketRole | null;
  /** The CV that the skills are compared with, and what it aims at. */
  cv: Pick<CvProfile, "cvId" | "name" | "targetRoleId"> | null;
  /** Every role there is to choose, and all of them together. */
  roles: MarketRole[];
  allJobs: number;
  /** How many jobs the role has in this scope, or that they are too few for anything below. */
  pool: { status: "ok" | "insufficient"; n: number };
  minimum: number;
  /** The other scopes in which this role has enough jobs. */
  enoughIn: Scope[];
  /** In both salary markets, whatever the scope is, and even when the pool is too small. */
  salaries: MarketSalary[];
  /** In order of demand. Empty when the pool is too small. */
  skills: MarketSkill[];
  /** How much of it the CV covers. Null when it aims at another role, and when the pool is too small. */
  fit: Fit | null;
  /** Whether any job of the pool says what it requires. Until the AI step (issue #13), none does. */
  isRequiredKnown: boolean;
  /** Null when nobody asked for it, and when the pool is too small. */
  trends: Trends | null;
  /** How each skill's share changed in 90 days. Null when the trends are. */
  changes: Changes | null;
};

const DAY = 24 * 60 * 60 * 1000;
const isEnough = (n: number) => n >= MIN_SAMPLE.pool;
const measured = (value: number | undefined, n: number, minimum: number): Measured =>
  value === undefined || n < minimum ? { status: "insufficient", n } : { status: "ok", value, n };

function salaryIn(
  market: SalaryMarket,
  stats: { metric: string; value: number; n: number }[],
): MarketSalary {
  const of = (metric: string) => stats.find((one) => one.metric === metric);
  const [p25, p50, p75] = [of("salary_p25"), of("salary_p50"), of("salary_p75")];
  const n = p50?.n ?? 0;
  const disclosed = of("salary_disclosed_share");
  return {
    market,
    range:
      p25 && p50 && p75 && n >= MIN_SAMPLE.salaries
        ? { status: "ok", p25: p25.value, p50: p50.value, p75: p75.value, n }
        : { status: "insufficient", n },
    disclosed: measured(disclosed?.value, disclosed?.n ?? 0, MIN_SAMPLE.pool),
  };
}

const statScopeOf = ({ remote, italy }: Scope) =>
  STAT_SCOPES.find((name) => SCOPES[name].remote === remote && SCOPES[name].italy === italy) ??
  "global";

export const createInsights = (
  { db }: Deps,
  actor: Actor,
  /** The CV whose target role the page opens on. */
  activeProfile: () => Promise<CvProfile | null>,
) => ({
  /**
   * What one role's jobs ask for, in one scope. Without a role it is the active CV's target, or else all
   * roles; `ALL_ROLES` asks for those. Null while no day is complete. A number from too few jobs never leaves
   * here.
   */
  market: async ({
    roleId,
    scope,
    trends,
  }: {
    roleId?: number;
    scope: Scope;
    trends?: Asked;
  }): Promise<Result<MarketInsights | null, "not_found">> => {
    if (!can(actor.role, "insight:read")) return fail("not_found");
    const cv = await activeProfile();
    const wanted = { roleId: roleId ?? cv?.targetRoleId ?? ALL_ROLES, scope, cv };
    return ok(await readMarket(db, { ...wanted, ...(trends && { trends }) }));
  },
});

/** How far back the trends go, and the one skill to show the trend of. */
type Asked = { span: TrendSpan; skillId?: number };
type Wanted = { roleId: number; scope: Scope; cv: CvProfile | null; trends?: Asked };

/**
 * The one reader of the daily numbers, for the insights and for market fit, so that both say the same.
 * A role that isn't listed any more gives all roles. Null while no day is complete.
 */
export async function readMarket(
  db: Db,
  { roleId, scope, cv, trends: asked }: Wanted,
): Promise<MarketInsights | null> {
  const [days] = await db
    .select({ first: min(marketDay.day), last: max(marketDay.day) })
    .from(marketDay)
    .where(isNotNull(marketDay.completedAt));
  if (!days?.first || !days.last) return null;
  const { first, last: asOf } = days;

  const statScope = statScopeOf(scope);
  const [roles, sizes, salaries] = await db.batch([
    db
      .select({ id: role.id, label: { en: role.labelEn, it: italianLabel(role) } })
      .from(role)
      .where(isNull(role.retiredAt))
      .orderBy(asc(sql`${role.labelEn} collate nocase`)),
    db
      .select({ scope: marketStat.scope, roleId: marketStat.roleId, n: marketStat.sampleSize })
      .from(marketStat)
      .where(
        and(
          eq(marketStat.metric, "pool_size"),
          inArray(marketStat.scope, [...STAT_SCOPES]),
          sql`${marketStat.roleId} in (select ${ALL_ROLES} union all select ${role.id} from ${role})`,
          eq(marketStat.day, asOf),
        ),
      ),
    db
      .select({
        metric: marketStat.metric,
        market: marketStat.scope,
        roleId: marketStat.roleId,
        value: marketStat.value,
        n: marketStat.sampleSize,
      })
      .from(marketStat)
      .where(
        and(
          inArray(marketStat.metric, [
            "salary_p25",
            "salary_p50",
            "salary_p75",
            "salary_disclosed_share",
          ]),
          inArray(marketStat.scope, [...SALARY_MARKETS]),
          inArray(marketStat.roleId, [roleId, ALL_ROLES]),
          eq(marketStat.day, asOf),
        ),
      ),
  ]);
  const jobsOf = (id: number, name: StatScope) =>
    sizes.find((size) => size.roleId === id && size.scope === name)?.n ?? 0;
  const listed = roles.map((one) => ({ ...one, jobs: jobsOf(one.id, statScope) }));
  const chosen = listed.find((one) => one.id === roleId) ?? null;
  const id = chosen?.id ?? ALL_ROLES;
  const n = jobsOf(id, statScope);

  const answer = {
    asOf,
    since: Date.parse(asOf) - Date.parse(first) < (POOL_DAYS - 1) * DAY ? first : null,
    role: chosen,
    cv: cv && { cvId: cv.cvId, name: cv.name, targetRoleId: cv.targetRoleId },
    roles: listed,
    allJobs: jobsOf(ALL_ROLES, statScope),
    minimum: MIN_SAMPLE.pool,
    enoughIn: STAT_SCOPES.filter((name) => name !== statScope && isEnough(jobsOf(id, name))).map(
      (name) => SCOPES[name],
    ),
    salaries: SALARY_MARKETS.map((market) =>
      salaryIn(
        market,
        salaries.filter((one) => one.market === market && one.roleId === id),
      ),
    ),
  };
  if (!isEnough(n))
    return {
      ...answer,
      pool: { status: "insufficient", n },
      skills: [],
      fit: null,
      isRequiredKnown: false,
      trends: null,
      changes: null,
    };

  const statsOf = (metric: "skill_demand" | "skill_share" | "skill_required_share") =>
    and(
      eq(marketStat.metric, metric),
      eq(marketStat.scope, statScope),
      eq(marketStat.roleId, id),
      eq(marketStat.day, asOf),
    );
  const numbers = {
    skillId: marketStat.skillId,
    value: marketStat.value,
    n: marketStat.sampleSize,
    version: marketStat.version,
  };
  const [demand, shares, required] = await db.batch([
    db
      .select({
        id: skill.id,
        label: { en: skill.labelEn, it: italianLabel(skill) },
        demand: marketStat.value,
      })
      .from(marketStat)
      .innerJoin(skill, eq(skill.id, marketStat.skillId))
      .where(statsOf("skill_demand"))
      .orderBy(desc(marketStat.value), asc(skill.id)),
    db.select(numbers).from(marketStat).where(statsOf("skill_share")),
    db.select(numbers).from(marketStat).where(statsOf("skill_required_share")),
  ]);
  const shareOf = new Map(shares.map((one) => [one.skillId, one.value]));
  const requiredOf = new Map(required.map((one) => [one.skillId, one]));
  const past = { scope: statScope, roleId: id, first, asOf };
  const [trends, changes] = asked
    ? await Promise.all([readTrends(db, { ...past, ...asked }), readChanges(db, past, shares)])
    : [null, null];
  const onCv = new Set(cv?.skills.map(({ skillId }) => skillId));
  const skills = demand.map((one) => {
    const found = requiredOf.get(one.id);
    return {
      ...one,
      share: shareOf.get(one.id) ?? 0,
      required: measured(found?.value, found?.n ?? 0, MIN_SAMPLE.requiredShare),
      isOnCv: onCv.has(one.id),
    };
  });
  return {
    ...answer,
    pool: { status: "ok", n },
    skills,
    fit: chosen && chosen.id === cv?.targetRoleId ? fitOf(skills) : null,
    isRequiredKnown: required.length > 0,
    trends,
    changes,
  };
}
