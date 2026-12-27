import { datesFor } from "../recorded-dates";
import feed from "./fixtures/page-1.json";

export function recorded(_url: URL, now: number) {
  const move = datesFor(now);
  return Response.json(
    feed.map((item) => (item.date ? { ...item, date: move(item.date).toISOString() } : item)),
  );
}
