const DAY = 24 * 60 * 60 * 1000;

/** Days are YYYY-MM-DD, in UTC. */
export const addDays = (day: string, days: number) =>
  new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);

/** The Monday of a day's week. */
export const mondayOf = (day: string) => addDays(day, -((new Date(day).getUTCDay() + 6) % 7));

/** The seven days of the week that starts on a Monday. */
export const daysOf = (monday: string) =>
  [0, 1, 2, 3, 4, 5, 6].map((days) => addDays(monday, days));

/** The Mondays of the weeks that are whole between two days, those included. */
export function wholeWeeks(first: string, last: string) {
  const weeks: string[] = [];
  for (
    let monday = mondayOf(addDays(first, 6));
    addDays(monday, 6) <= last;
    monday = addDays(monday, 7)
  )
    weeks.push(monday);
  return weeks;
}
