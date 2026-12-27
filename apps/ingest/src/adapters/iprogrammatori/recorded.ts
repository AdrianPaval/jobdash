import { datesFor } from "../recorded-dates";
import feed from "./fixtures/page-1.json";

export function recorded(_url: URL, now: number) {
  const move = datesFor(now);
  const moved = feed.xml.replace(
    /<date>(\d+)\/(\d+)\/(\d+)</g,
    (_, day: string, month: string, year: string) =>
      `<date>${move(`${year}-${month}-${day}`).toISOString().slice(0, 10).split("-").reverse().join("/")}<`,
  );
  return new Response(moved, { headers: { "Content-Type": "text/xml" } });
}
