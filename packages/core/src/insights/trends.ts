import type { Db } from "@jobdash/db/client";
import { marketDay, marketStat } from "@jobdash/db/schema/insights";
import { and, asc, between, eq, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { MIN_SAMPLE } from "../scoring/config";
import { readSourceNames } from "../sources/names";
import { POOL_DAYS, type Metric, type StatScope } from "./metrics";
import { addDays, daysOf, mondayOf, wholeWeeks } from "./weeks";

/** How many weeks a trend goes back at most. */
export const TREND_SPANS = { "6m": 26, "1y": 52, all: Infinity } as const;
export type TrendSpan = keyof typeof TREND_SPANS;

/** The trends need this many days of numbers. */
const TREND_DAYS = 30;
const AVERAGE_WEEKS = 4;

/** Why a week has no number: too few jobs, a day without numbers, or a skill that few jobs asked for. */
export type Gap = { status: "insufficient"; n: number } | { status: "missing" | "unranked" };
export type TrendWeek = {
  /** Its Monday, YYYY-MM-DD. */
  week: string;
  number: { status: "ok"; value: number } | Gap;
  /** The names of the sources that didn't answer well on one of its days. */
  degraded: string[];
};
export type Trend = {
  weeks: TrendWeek[];
  /** The days from which the number was worked out in another way. */
  changedOn: string[];
};
export type Trends =
  | {
      status: "waiting";
      /** The day they start on. */
      from: string;
    }
  | {
      status: "ok";
      /** How many jobs were first seen each week. */
      newJobs: Trend;
      /** Of the last four weeks. Null when one of them has no number. */
      newJobsAverage: number | null;
      /** The share of jobs that asked for the chosen skill, on each week's Monday. */
      skill: (Trend & { id: number }) | null;
    };

const keysSchema = z.array(z.string());
const versionsSchema = z.record(z.string(), z.number());
const completeDays = (db: Db) =>
  db
    .select({
      day: marketDay.day,
      degraded: marketDay.degradedSources,
      versions: marketDay.metricVersions,
    })
    .from(marketDay)
    .where(isNotNull(marketDay.completedAt))
    .orderBy(asc(marketDay.day));

type Wanted = {
  scope: StatScope;
  roleId: number;
  /** The first and the last complete day. */
  first: string;
  asOf: string;
};

/** What `readMarket` says about the past. Only it calls this, with a role that has enough jobs today. */
export async function readTrends(
  db: Db,
  { scope, roleId, first, asOf, span, skillId }: Wanted & { span: TrendSpan; skillId?: number },
): Promise<Trends> {
  const from = addDays(first, TREND_DAYS);
  if (asOf < from) return { status: "waiting", from };

  const weeks = wholeWeeks(first, asOf).slice(-TREND_SPANS[span]);
  const start = weeks[0] ?? asOf;
  const numbersOf = (metric: Metric, skill = 0) =>
    db
      .select({ day: marketStat.day, value: marketStat.value, n: marketStat.sampleSize })
      .from(marketStat)
      .where(
        and(
          eq(marketStat.metric, metric),
          eq(marketStat.scope, scope),
          eq(marketStat.roleId, roleId),
          between(marketStat.day, start, asOf),
          eq(marketStat.skillId, skill),
        ),
      );
  const [[days, pools, added, shares], nameOf] = await Promise.all([
    db.batch([
      completeDays(db),
      numbersOf("pool_size"),
      numbersOf("new_jobs"),
      numbersOf("skill_share", skillId ?? -1),
    ]),
    readSourceNames(db),
  ]);
  const known = new Map(
    days.map(({ day, degraded, versions }) => [
      day,
      {
        degraded: keysSchema.parse(JSON.parse(degraded)).map(nameOf),
        versions: versionsSchema.parse(JSON.parse(versions)),
      },
    ]),
  );

  const trendOf = (metric: Metric, valueOf: (monday: string) => TrendWeek["number"]): Trend => ({
    weeks: weeks.map((week) => {
      const inWeek = daysOf(week).map((day) => known.get(day));
      const n = pools.find(({ day }) => day === week)?.n ?? 0;
      return {
        week,
        number: inWeek.some((day) => day?.versions[metric] === undefined)
          ? { status: "missing" }
          : n < MIN_SAMPLE.pool
            ? { status: "insufficient", n }
            : valueOf(week),
        degraded: [...new Set(inWeek.flatMap((day) => day?.degraded ?? []))].sort(),
      };
    }),
    changedOn: changesOf(metric),
  });
  const changesOf = (metric: Metric) => {
    const versions = [...known].flatMap(([day, { versions }]) =>
      versions[metric] === undefined ? [] : [{ day, version: versions[metric] }],
    );
    return versions
      .filter(({ version }, n) => n > 0 && version !== versions[n - 1]?.version)
      .map(({ day }) => day)
      .filter((day) => weeks.includes(mondayOf(day)));
  };

  // A day's own number, or the whole week's on its Monday: either way they add up to the week.
  const perWeek = new Map<string, number>();
  for (const { day, value } of added)
    perWeek.set(mondayOf(day), (perWeek.get(mondayOf(day)) ?? 0) + value);
  const newJobs = trendOf("new_jobs", (week) => ({
    status: "ok",
    value: perWeek.get(week) ?? 0,
  }));
  const last = newJobs.weeks
    .slice(-AVERAGE_WEEKS)
    .flatMap(({ number }) => (number.status === "ok" ? [number.value] : []));
  return {
    status: "ok",
    newJobs,
    newJobsAverage:
      last.length === AVERAGE_WEEKS
        ? last.reduce((sum, value) => sum + value, 0) / AVERAGE_WEEKS
        : null,
    skill:
      skillId === undefined
        ? null
        : {
            id: skillId,
            ...trendOf("skill_share", (week) => {
              const found = shares.find(({ day }) => day === week);
              return found ? { status: "ok", value: found.value } : { status: "unranked" };
            }),
          },
  };
}

/** How much a share went up or down in 90 days, from -1 to 1, or why that can't be said. */
export type Change = { status: "ok"; value: number } | Gap;
type Share = { skillId: number; value: number; version: number };

/** Until there are 90 days of numbers, the day they start on. Then what changed, by skill. */
export type Changes = { from: string } | { from: null; of: Record<number, Change> };

/**
 * What changed since 90 days ago, for the skills of today. When that day has no numbers, a day of the week
 * before it stands in.
 */
export async function readChanges(
  db: Db,
  { scope, roleId, first, asOf }: Wanted,
  now: Share[],
): Promise<Changes> {
  const from = addDays(first, POOL_DAYS);
  if (asOf < from) return { from };

  const then = addDays(asOf, -POOL_DAYS);
  const before = await db
    .select({
      day: marketStat.day,
      metric: marketStat.metric,
      skillId: marketStat.skillId,
      value: marketStat.value,
      n: marketStat.sampleSize,
      version: marketStat.version,
    })
    .from(marketStat)
    .innerJoin(marketDay, and(eq(marketDay.day, marketStat.day), isNotNull(marketDay.completedAt)))
    .where(
      and(
        inArray(marketStat.metric, ["pool_size", "skill_share"]),
        eq(marketStat.scope, scope),
        eq(marketStat.roleId, roleId),
        between(marketStat.day, addDays(then, -6), then),
      ),
    );
  const day = before.reduce((latest, one) => (one.day > latest ? one.day : latest), "");
  const ofDay = before.filter((one) => one.day === day);
  const n = ofDay.find(({ metric }) => metric === "pool_size")?.n ?? 0;
  const shareOf = new Map(
    ofDay.filter(({ metric }) => metric === "skill_share").map((one) => [one.skillId, one]),
  );
  const changeOf = (today: Share): Change => {
    if (!day) return { status: "missing" };
    if (n < MIN_SAMPLE.pool) return { status: "insufficient", n };
    const old = shareOf.get(today.skillId);
    if (!old) return { status: "unranked" };
    // Two ways of counting can't be compared.
    if (today.version !== old.version) return { status: "missing" };
    return { status: "ok", value: today.value - old.value };
  };
  return { from: null, of: Object.fromEntries(now.map((one) => [one.skillId, changeOf(one)])) };
}
