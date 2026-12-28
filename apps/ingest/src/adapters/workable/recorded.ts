import { datesFor } from "../recorded-dates";
import altopiano from "./fixtures/altopiano.json";

export function recorded(slug: string, now: number) {
  const move = datesFor(now);
  return slug === "altopiano"
    ? {
        ...altopiano,
        jobs: altopiano.jobs.map((job) => ({
          ...job,
          published_on: move(job.published_on).toISOString().slice(0, 10),
        })),
      }
    : undefined;
}
