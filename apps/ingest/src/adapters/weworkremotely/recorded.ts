import { datesFor } from "../recorded-dates";
import feed from "./fixtures/page-1.json";

/** The same jobs for every category. */
export function recorded(_url: URL, now: number) {
  const move = datesFor(now);
  const moved = feed.xml.replace(
    /<(pubDate|expires_at)>([^<]+)</g,
    (_, name: string, date: string) => `<${name}>${move(date).toUTCString()}<`,
  );
  return new Response(moved, { headers: { "Content-Type": "application/rss+xml" } });
}
