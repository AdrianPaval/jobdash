import { datesFor } from "../recorded-dates";
import mosaico from "./fixtures/mosaico.json";
import velaria from "./fixtures/velaria.json";

const boards = new Map(Object.entries({ mosaico, velaria }));

export function recorded(slug: string, now: number) {
  const board = boards.get(slug);
  const move = datesFor(now);
  return (
    board && {
      ...board,
      jobs: board.jobs.map((job) => ({ ...job, publishedAt: move(job.publishedAt).toISOString() })),
    }
  );
}
