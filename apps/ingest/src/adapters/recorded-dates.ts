/** When the newest job of every fixture was published (`scripts/record-fixtures.ts`). */
const NEWEST = Date.parse("2026-06-15T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

/** Moves a fixture's dates so that its newest job is from today, and a run shows something recent. */
export function datesFor(now: number) {
  // By whole days: a second run on the same day finds nothing changed.
  const moveBy = Math.floor((now - NEWEST) / DAY) * DAY;
  return (date: string) => new Date(Date.parse(date) + moveBy);
}
