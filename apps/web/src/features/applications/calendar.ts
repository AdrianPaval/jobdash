const DAY = 24 * 60 * 60 * 1000;

const isoDay = (date: Date, timeZone?: string) => {
  const parts = new Intl.DateTimeFormat("en", {
    ...{ year: "numeric", month: "2-digit", day: "2-digit" },
    ...(timeZone && { timeZone }),
  }).formatToParts(date);
  const part = (wanted: string) => parts.find(({ type }) => type === wanted)?.value ?? "";
  return `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}`;
};

/** The day it is for whoever looks at the screen, `YYYY-MM-DD`. Only in the browser. */
export const localDay = (now = new Date()) => isoDay(now);

/** The same for the server, which doesn't know where they are: the day in Rome. */
export const romeDay = (now = new Date()) => isoDay(now, "Europe/Rome");

/** How many days ago it was. A day that hasn't come yet here, because it was noted further east, is today. */
export const daysSince = (day: string, today: string) =>
  Math.max(0, Math.round((Date.parse(today) - Date.parse(day)) / DAY));

/** How many days until a day. Less than 0 once it has passed. */
export const daysUntil = (day: string, today: string) =>
  Math.round((Date.parse(day) - Date.parse(today)) / DAY);

/** Whether an application has been waiting so long that it says so. `quietAfter` is core's. */
export const isQuiet = (since: string, today: string, quietAfter: number) =>
  daysSince(since, today) >= quietAfter;

/** What is wrong with the day at `index`, and the day that it collides with. */
export type DayProblem = { index: number } & (
  { is: "noDay" | "futureDay" } | { is: "beforePrevious" | "afterNext"; than: string }
);

/** The first day of a history that can't be right. One that was changed is to blame before its neighbours. */
export function findDayProblem(days: string[], before: string[], today: string): DayProblem | null {
  const all = days.map((_, index) => index);
  const isChanged = (index: number) => days[index] !== before[index];
  const check = (index: number): DayProblem | null => {
    const [day = "", previous = "", next = ""] = [days[index], days[index - 1], days[index + 1]];
    // A year that is still being typed is such as 0002.
    if (day < "2000") return { index, is: "noDay" };
    // One noted further east may be tomorrow here.
    if (day > today && isChanged(index)) return { index, is: "futureDay" };
    if (previous >= "2000" && day < previous)
      return { index, is: "beforePrevious", than: previous };
    if (next >= "2000" && day > next) return { index, is: "afterNext", than: next };
    return null;
  };
  for (const index of [...all.filter(isChanged), ...all]) {
    const problem = check(index);
    if (problem) return problem;
  }
  return null;
}
