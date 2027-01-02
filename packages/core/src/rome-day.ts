const DAY = 24 * 60 * 60 * 1000;
const inRome = new Intl.DateTimeFormat("en", {
  ...{ timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" },
});

/** The calendar day it is in Rome, `YYYY-MM-DD`. For when there is no browser to ask. */
export function romeDay(at: Date) {
  const parts = new Map(inRome.formatToParts(at).map(({ type, value }) => [type, value]));
  return [parts.get("year"), parts.get("month"), parts.get("day")].join("-");
}

/** The calendar day so many days later, or before. */
export const addDays = (day: string, days: number) =>
  new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);

/** From 0 for Sunday. */
export const weekdayOf = (day: string) => new Date(day).getUTCDay();
