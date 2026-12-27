import { datesFor } from "../recorded-dates";
import fiordo from "./fixtures/fiordo.json";

export function recorded(slug: string, now: number) {
  const move = datesFor(now);
  return slug === "fiordo"
    ? {
        ...fiordo,
        jobs: fiordo.jobs.map((job) => ({
          ...job,
          first_published: move(job.first_published).toISOString(),
        })),
      }
    : undefined;
}
