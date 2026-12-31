import { createDb } from "@jobdash/db/client";
import { STAT_SCOPES } from "@jobdash/db/schema/insights";
import { closeDayStatement, openDayStatement, scopeStatements } from "../ingest/aggregate";
import { sqlOf } from "./sql-of";

const DAY = 24 * 60 * 60 * 1000;
const DAILY_FOR = 90;
const MONDAY = 1;

/**
 * SQL that works out the market insights of the past year (ADR 0025), a statement per line: today, and
 * each day that isn't complete. Days older than 90 are kept by the week.
 */
export function insightsSql(now: Date, complete: Set<string>) {
  const db = createDb({} as D1Database); // only its SQL is used
  const days = Array.from({ length: 365 }, (_, ago) => ({
    ago,
    date: new Date(now.getTime() - ago * DAY),
  }))
    .filter(({ ago, date }) => ago < DAILY_FOR || date.getUTCDay() === MONDAY)
    .map(({ ago, date }) => ({ ago, day: date.toISOString().slice(0, 10) }))
    .filter(({ ago, day }) => ago === 0 || !complete.has(day));
  return sqlOf(
    days.flatMap(({ day }) => [
      openDayStatement(db, day),
      ...STAT_SCOPES.flatMap((scope) => [...scopeStatements(db, day, scope)]),
      closeDayStatement(db, day, now),
    ]),
  );
}
