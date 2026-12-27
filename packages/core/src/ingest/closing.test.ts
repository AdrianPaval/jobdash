import { env } from "cloudflare:workers";
import { sourceRun } from "@jobdash/db/schema/ingest";
import { and, eq } from "drizzle-orm";
import { expect, test } from "vitest";
import {
  listAllJobs,
  makeActor,
  makePosting,
  newSource,
  runSource,
  testCore,
  type TestCore,
} from "../testing/index";
import type { NormalizedPosting } from "./normalized-posting";

const DAY = 24 * 60 * 60 * 1000;

let companies = 0;
/** A source with some open jobs of one company, and what a day's run does to them. */
async function sourceWith(titles: string[], values: Partial<NormalizedPosting> = {}) {
  const world = testCore(env);
  const source = newSource();
  const companyName = `Closers q${companies++}q`; // no name starts another one
  const postings = titles.map((title) => makePosting({ companyName, title, ...values }));
  await runSource(world, source, postings);
  return {
    world,
    source,
    postings,
    nextDay: (sent: NormalizedPosting[], outcome: Parameters<typeof runSource>[3] = {}) => {
      world.clock.advance(DAY);
      return runSource(world, source, sent, outcome);
    },
    /** Found by its words, so the index has to agree with the job. */
    openTitles: () => titlesFound(world, companyName),
  };
}
const titlesFound = async (world: TestCore, query: string) =>
  (await listAllJobs(world, { query })).map(({ title }) => title).sort();

const counted = async ({ db }: TestCore, sourceKey: string, runId: number) => {
  const [row] = await db
    .select()
    .from(sourceRun)
    .where(and(eq(sourceRun.ingestRunId, runId), eq(sourceRun.sourceKey, sourceKey)));
  return row;
};

test("a job leaves search after two ok runs without it, and comes back when its posting does", async () => {
  const { world, source, postings, nextDay, openTitles } = await sourceWith(["Gone", "Staying"]);
  const [gone, staying] = postings as [NormalizedPosting, NormalizedPosting];
  const two = { closeAfterMissedRuns: 2 };
  await nextDay([staying], two);
  expect(await openTitles()).toEqual(["Gone", "Staying"]);
  const jobId = (await listAllJobs(world)).find(({ title }) => title === "Gone")?.id ?? 0;

  const closing = await nextDay([staying], two);
  expect(await openTitles()).toEqual(["Staying"]);
  expect(await counted(world, source, closing.runId)).toMatchObject({ closed: 1, reopened: 0 });
  const { jobs } = world.core.as(await makeActor(world));
  expect(await jobs.detail({ id: jobId })).toMatchObject({ ok: false });

  const reopening = await nextDay([gone, staying], two);
  expect(reopening.saved).toEqual({ new: 0, updated: 0 });
  expect(await openTitles()).toEqual(["Gone", "Staying"]);
  expect(await counted(world, source, reopening.runId)).toMatchObject({ closed: 0, reopened: 1 });
  expect(await jobs.detail({ id: jobId }), "the same job as before").toMatchObject({ ok: true });
});

test("an outage of any length closes nothing", async () => {
  const titles = ["One", "Two", "Three", "Four"];
  const { postings, nextDay, openTitles } = await sourceWith(titles);
  const two = { closeAfterMissedRuns: 2 };
  await nextDay(postings.slice(1), two); // one ok run without "One"
  for (let day = 0; day < 10; day++) {
    expect((await nextDay([], { ...two, problem: "http_503" })).source).toBe("failed");
    expect((await nextDay([], { ...two, invalid: 4 })).source).toBe("degraded");
  }
  expect(await openTitles()).toEqual([...titles].sort());
  await nextDay(postings.slice(1), two); // the second ok one
  expect(await openTitles()).toEqual(["Four", "Three", "Two"]);
});

test("an empty feed is degraded while three jobs or more are open, and believed below that", async () => {
  const three = await sourceWith(["One", "Two", "Three"]);
  for (let day = 0; day < 5; day++) {
    const run = await three.nextDay([], { closeAfterMissedRuns: 2 });
    expect(run).toMatchObject({ source: "degraded", run: "partial" });
  }
  expect(await three.openTitles()).toHaveLength(3);
  const two = await sourceWith(["One", "Two"]);
  await two.nextDay([], { closeAfterMissedRuns: 2 });
  await two.nextDay([], { closeAfterMissedRuns: 2 });
  expect(await two.openTitles()).toEqual([]);
});

test("a feed cut off below half of the last one is degraded, and its absences don't count", async () => {
  const titles = Array.from({ length: 20 }, (_, n) => `Job ${n}`);
  const { world, source, postings, nextDay, openTitles } = await sourceWith(titles);
  const one = { closeAfterMissedRuns: 1 };
  const cutOff = await nextDay(postings.slice(0, 9), one);
  expect(cutOff.source).toBe("degraded");
  expect(await counted(world, source, cutOff.runId)).toMatchObject({ problem: "feed_shrunk" });
  expect(await openTitles()).toHaveLength(20);
  // Whole again, but for half of it exactly: that can happen.
  expect((await nextDay(postings, one)).source).toBe("ok");
  expect((await nextDay(postings.slice(0, 10), one)).source).toBe("ok");
  expect(await openTitles()).toHaveLength(10);
});

test("the source's word closes a job at once, and its word that one is open keeps it", async () => {
  const { postings, nextDay, openTitles } = await sourceWith(["Filled", "Running", "Unknown"]);
  const [filled, running] = postings.map(({ sourceId }) => sourceId) as [string, string];
  await nextDay([], { skipped: 3, closed: [filled], open: [running], closeAfterMissedRuns: 1 });
  expect(await openTitles()).toEqual(["Running"]);
});

test("a source that calls most of its jobs closed at once isn't believed", async () => {
  const titles = Array.from({ length: 20 }, (_, n) => `Job ${n}`);
  const { world, source, postings, nextDay, openTitles } = await sourceWith(titles);
  const ids = postings.map(({ sourceId }) => sourceId);
  const doubtful = await nextDay(postings, { closed: ids.slice(0, 11), open: ids.slice(11) });
  expect(doubtful.source).toBe("degraded");
  expect(await counted(world, source, doubtful.runId)).toMatchObject({
    problem: "too_many_closed",
    closed: 0,
  });
  expect(await openTitles()).toHaveLength(20);
  const likely = await nextDay(postings, { closed: ids.slice(0, 10), open: ids.slice(10) });
  expect(likely.source).toBe("ok");
  expect(await openTitles()).toHaveLength(10);
});

test("what a source says two runs in a row is believed, however much it closes", async () => {
  const titles = Array.from({ length: 20 }, (_, n) => `Job ${n}`);
  const { postings, nextDay, openTitles } = await sourceWith(titles);
  const ids = postings.map(({ sourceId }) => sourceId);
  const answer = { closed: ids.slice(0, 15), open: ids.slice(15) };
  expect((await nextDay([], { skipped: 20, ...answer })).source).toBe("degraded");
  expect(await openTitles()).toHaveLength(20);
  expect((await nextDay([], { skipped: 20, ...answer })).source).toBe("ok");
  expect(await openTitles()).toHaveLength(5);
});

test("a feed that stays cut off is doubted for a week, and then it is the new normal", async () => {
  const titles = Array.from({ length: 40 }, (_, n) => `Job ${n}`);
  const { postings, nextDay, openTitles } = await sourceWith(titles);
  const one = { closeAfterMissedRuns: 1 };
  await nextDay([], one); // an empty answer isn't what the next one is compared with either
  for (let day = 2; day <= 7; day++)
    expect((await nextDay(postings.slice(0, 5), one)).source, `day ${day}`).toBe("degraded");
  expect(await openTitles()).toHaveLength(40);
  expect((await nextDay(postings.slice(0, 5), one)).source).toBe("ok");
  expect(await openTitles()).toHaveLength(5);
});

test("an expired job closes on the day, also while its source is down", async () => {
  const expiresAt = new Date("2026-06-17T00:00:00Z");
  const { postings, nextDay, openTitles } = await sourceWith(["Ending"], { expiresAt });
  await nextDay(postings);
  expect(await openTitles()).toEqual(["Ending"]);
  await nextDay([], { problem: "http_503" });
  expect(await openTitles()).toEqual([]);
  await nextDay(postings);
  expect(await openTitles(), "still in the feed, with the same date").toEqual([]);
  await nextDay(postings.map((one) => ({ ...one, expiresAt: new Date("2026-07-17") })));
  expect(await openTitles(), "renewed").toEqual(["Ending"]);
});

test("a posting that has already expired is never stored", async () => {
  const { openTitles } = await sourceWith(["Too Late"], { expiresAt: new Date("2026-06-01") });
  expect(await openTitles()).toEqual([]);
});

test("a source that is switched off still loses its expired and its stale jobs", async () => {
  const expiresAt = new Date("2026-06-17T00:00:00Z");
  const { world, source, nextDay, openTitles } = await sourceWith(["Dated"], { expiresAt });
  await nextDay([makePosting({ companyName: "Undated Works", title: "Undated" })]);
  await env.DB.prepare("UPDATE source SET enabled = 0 WHERE key = ?").bind(source).run();
  world.clock.advance(DAY);
  await runSource(world, newSource(), []);
  expect(await openTitles()).toEqual([]);
  world.clock.advance(57 * DAY);
  await runSource(world, newSource(), []);
  expect(await titlesFound(world, "undated works")).toEqual(["Undated"]);
  world.clock.advance(2 * DAY);
  await runSource(world, newSource(), []);
  expect(await titlesFound(world, "undated works")).toEqual([]);
});

test("a repeated last step counts nothing twice", async () => {
  const { world, source, nextDay, openTitles } = await sourceWith(["Once", "Twice"]);
  const { runId } = await nextDay([], { closeAfterMissedRuns: 2 });
  const again = await world.core.system().ingest.finishSource({
    runId,
    sourceKey: source,
    counts: { fetched: 0, new: 0, updated: 0, invalid: 0 },
    problem: null,
    closeAfterMissedRuns: 2,
    checked: null,
  });
  expect(again).toBe("ok");
  expect(await openTitles()).toEqual(["Once", "Twice"]);
});

test("one run closes and reopens 250 jobs", async () => {
  const titles = Array.from({ length: 250 }, (_, n) => `Row ${n}`);
  const { world, source, postings, nextDay, openTitles } = await sourceWith(titles);
  const extra = Array.from({ length: 400 }, () => makePosting({ companyName: "Ballast" }));
  await nextDay(extra, { closeAfterMissedRuns: 1 });
  expect(await openTitles()).toEqual([]);
  const { runId } = await nextDay([...postings, ...extra], { closeAfterMissedRuns: 1 });
  expect(await counted(world, source, runId)).toMatchObject({ reopened: 250 });
  expect(await openTitles()).toHaveLength(250);
});

test("a source is asked about the open postings that its feed left out", async () => {
  const { world, source, postings, nextDay } = await sourceWith(["Seen", "Left out", "Closed"]);
  const [, leftOut, closed] = postings.map(({ sourceId }) => sourceId) as [string, string, string];
  await nextDay(postings, { closed: [closed] });
  const { runId } = await nextDay(postings.slice(0, 1));
  const { ingest } = world.core.system();
  expect(await ingest.unseenPostings({ sourceKey: source, runId })).toEqual([leftOut]);
});
