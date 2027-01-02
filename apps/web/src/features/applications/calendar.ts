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
