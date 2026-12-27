import { datesFor } from "../recorded-dates";
import cantiereNove from "./fixtures/cantiere-nove.json";

export function recorded(slug: string, now: number) {
  const move = datesFor(now);
  return slug === "cantiere-nove"
    ? cantiereNove.map((job) => ({
        ...job,
        createdAt: move(new Date(job.createdAt).toISOString()).getTime(),
      }))
    : undefined;
}
