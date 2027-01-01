import { createDb } from "@jobdash/db/client";
import { STAT_SCOPES } from "@jobdash/db/schema/insights";
import {
  closeDayStatement,
  newJobsStatements,
  openDayStatement,
  salaryStatements,
  scopeStatements,
} from "../ingest/aggregate";
import { firstDailyWeek, rollUpStatements } from "../ingest/roll-up";
import { addDays, daysOf, mondayOf, wholeWeeks } from "../insights/weeks";
import { sqlOf } from "./sql-of";

const DAYS = 365;
/** A source was down on these days of every year, so that the trends have an outage to show. */
const OUTAGE = ["11-17", "11-18", "11-19"];

/**
 * SQL that works out the market insights of the past year (ADR 0025), a statement per line: today, the last
 * day that was worked out, because it wasn't over, and each day that isn't complete. Weeks older than 90
 * days are kept by the week.
 */
export function insightsSql(now: Date, complete: Set<string>) {
  const db = createDb({} as D1Database); // only its SQL is used
  const today = now.toISOString().slice(0, 10);
  const lastDone = [...complete].sort().at(-1);
  const isDue = (day: string) => day === today || day === lastDone || !complete.has(day);
  const dayStatements = (day: string, isKept: boolean) => [
    openDayStatement(db, day),
    ...STAT_SCOPES.flatMap((scope) => [
      ...(isKept ? scopeStatements(db, day, scope) : newJobsStatements(db, day, scope)),
    ]),
    ...(isKept ? salaryStatements(db, day) : []),
    closeDayStatement(db, day, now),
  ];

  const daily = firstDailyWeek(today);
  const weeks = wholeWeeks(addDays(today, 1 - DAYS), addDays(daily, -1));
  const days = [];
  for (let day = daily; day <= today; day = addDays(day, 1)) days.push(day);
  const outage = OUTAGE.map((day) => `'${day}'`).join(", ");
  return [
    sqlOf([
      // A week is worked out as a whole, because its Monday holds the sum.
      ...weeks.flatMap((monday) => [
        ...(daysOf(monday).some(isDue)
          ? daysOf(monday).flatMap((day) => dayStatements(day, day === mondayOf(day)))
          : []),
        ...rollUpStatements(db, monday),
      ]),
      ...days.filter(isDue).flatMap((day) => dayStatements(day, true)),
    ]),
    `UPDATE market_day SET degraded_sources = '["jobicy"]' WHERE substr(day, 6) IN (${outage});`,
  ].join("\n");
}
