import { datesFor } from "../recorded-dates";
import page1 from "./fixtures/page-1.json";
import page2 from "./fixtures/page-2.json";

export function recorded({ pathname, searchParams }: URL, now: number) {
  if (pathname.endsWith("/status")) {
    // Jobicy's ids are numbers. Those of the test catalog aren't.
    const ids = (searchParams.get("ids")?.split(",") ?? []).map(Number).filter(Number.isInteger);
    return Response.json({ jobs: ids.map((id) => ({ id, status: "active" })) });
  }
  const page = searchParams.get("cursor") === "page-2" ? page2 : page1;
  const toMove = datesFor(now);
  const move = (date: string) => toMove(date).toISOString();
  return Response.json({
    ...page,
    jobs: page.jobs.map((job) => ({
      ...job,
      pubDate: move(job.pubDate),
      expiryDate: move(job.expiryDate),
    })),
  });
}
