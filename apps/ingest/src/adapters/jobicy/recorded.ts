import page1 from "./fixtures/page-1.json";
import page2 from "./fixtures/page-2.json";

const NEWEST = Date.parse("2026-06-15T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

/** The fixture, with its newest job published today, so that a run shows something recent. */
export function recorded({ searchParams }: URL, now: number) {
  const page = searchParams.get("cursor") === "page-2" ? page2 : page1;
  // By whole days: a second run on the same day finds nothing changed.
  const moveBy = Math.floor((now - NEWEST) / DAY) * DAY;
  const move = (date: string) => new Date(Date.parse(date) + moveBy).toISOString();
  return {
    ...page,
    jobs: page.jobs.map((job) => ({
      ...job,
      pubDate: move(job.pubDate),
      expiryDate: move(job.expiryDate),
    })),
  };
}
