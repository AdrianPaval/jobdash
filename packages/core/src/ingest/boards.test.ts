import { env } from "cloudflare:workers";
import { source } from "@jobdash/db/schema/ingest";
import { posting } from "@jobdash/db/schema/jobs";
import { eq, like } from "drizzle-orm";
import { expect, test } from "vitest";
import {
  listAllJobs,
  makePosting,
  newSource,
  runBoards,
  runSource,
  testCore,
  type TestCore,
} from "../testing/index";
import type { NormalizedPosting } from "./normalized-posting";

const DAY = 24 * 60 * 60 * 1000;

let boards = 0;
/** A board no other test has, and jobs of its company. */
function newBoard(titles: string[] = ["One"], values: Partial<NormalizedPosting> = {}) {
  const companyName = `Boarders q${boards++}q`; // no name starts another one
  const key = `ashby:board-${boards}`;
  const postings = titles.map((title) => makePosting({ companyName, title, ...values }));
  return { key, companyName, postings };
}
const titlesOf = async (world: TestCore, { companyName }: { companyName: string }) =>
  (await listAllJobs(world, { query: companyName })).map(({ title }) => title).sort();
const rowOf = async ({ db }: TestCore, key: string) => {
  const [row] = await db.select().from(source).where(eq(source.key, key));
  return row;
};

test("a company taken off the list loses its jobs at the next run, and the others keep theirs", async () => {
  const world = testCore(env);
  const [gone, staying] = [newBoard(["One", "Two"]), newBoard()];
  const feed = newSource();
  const onFeed = makePosting({ companyName: "Feeders", title: "Still here" });
  await runSource(world, feed, [onFeed]);
  await runBoards(world, { [gone.key]: gone.postings, [staying.key]: staying.postings });
  world.clock.advance(DAY);
  await runBoards(world, { [staying.key]: staying.postings });

  expect(await titlesOf(world, gone)).toEqual([]);
  expect(await titlesOf(world, staying)).toEqual(["One"]);
  expect(await titlesOf(world, { companyName: "Feeders" }), "a feed isn't on the list").toEqual([
    "Still here",
  ]);
  const closed = await world.db
    .select({ reason: posting.closeReason })
    .from(posting)
    .where(eq(posting.sourceKey, gone.key));
  // Not "absent", which insights count as closed by the employer (ADR 0025).
  expect(closed.map(({ reason }) => reason)).toEqual(["stale", "stale"]);
  expect(await rowOf(world, gone.key)).toMatchObject({
    enabled: true,
    removedAt: new Date(world.clock.now() - 5_000), // when the run started
  });
  expect(await rowOf(world, staying.key)).toMatchObject({ removedAt: null });
});

test("a company put back on the list gets its jobs back", async () => {
  const world = testCore(env);
  const [board, other] = [newBoard(["One", "Two"]), newBoard()];
  await runBoards(world, { [board.key]: board.postings, [other.key]: [] });
  world.clock.advance(DAY);
  await runBoards(world, { [other.key]: [] });
  expect(await titlesOf(world, board)).toEqual([]);
  world.clock.advance(DAY);
  await runBoards(world, { [board.key]: board.postings.slice(0, 1), [other.key]: [] });
  expect(await titlesOf(world, board), "only what the board still has").toEqual(["One"]);
  expect(await rowOf(world, board.key)).toMatchObject({ removedAt: null });
});

test("an empty company list closes nothing", async () => {
  const world = testCore(env);
  const board = newBoard(["One", "Two"]);
  await runBoards(world, { [board.key]: board.postings });
  for (let day = 0; day < 3; day++) {
    world.clock.advance(DAY);
    await runSource(world, newSource(), []);
  }
  expect(await titlesOf(world, board)).toEqual(["One", "Two"]);
  expect(await rowOf(world, board.key)).toMatchObject({ removedAt: null });
});

test("a removed company's job stays while another source has it", async () => {
  const world = testCore(env);
  const [board, other] = [newBoard(), newBoard()];
  const [feed, listed] = [
    newSource(),
    makePosting({ companyName: board.companyName, title: "One" }),
  ];
  await runBoards(world, { [board.key]: board.postings, [other.key]: [] });
  await runSource(world, feed, [listed]);
  await runBoards(world, { [other.key]: [] });
  expect(await listAllJobs(world, { query: board.companyName })).toMatchObject([
    { applyUrl: listed.applyUrl, alsoOn: [] },
  ]);
});

test("the owner's own switch stays as it is, on the list or off it", async () => {
  const world = testCore(env);
  const [board, other] = [newBoard(), newBoard()];
  await runBoards(world, { [board.key]: board.postings, [other.key]: [] });
  await world.db.update(source).set({ enabled: false }).where(eq(source.key, board.key));
  const start = (keys: string[]) =>
    world.core.system().ingest.startRun({
      instanceId: world.ids.new(),
      trigger: "manual",
      sources: keys.map((key) => ({ key, adapter: "ashby", name: "Renamed" })),
    });
  const run = await start([board.key, other.key]);
  if (!run.ok) throw new Error(run.error.code);
  expect(run.value.sourceKeys).toEqual([other.key]);
  await world.core.system().ingest.finishRun(run.value.runId);
  expect(await titlesOf(world, board), "switched off isn't taken off the list").toEqual(["One"]);
  expect(await rowOf(world, board.key)).toMatchObject({ enabled: false, name: "Renamed" });
});

test("a list as long as we allow is synced in one run", async () => {
  const world = testCore(env);
  const many = Object.fromEntries(
    Array.from({ length: 100 }, (_, n) => [`lever:many-${n}`, [] as NormalizedPosting[]]),
  );
  await runBoards(world, many);
  await runBoards(world, { "lever:many-0": [] });
  const rows = await world.db.select().from(source).where(like(source.key, "lever:many-%"));
  expect(rows).toHaveLength(100);
  expect(rows.filter(({ removedAt }) => removedAt === null).map(({ key }) => key)).toEqual([
    "lever:many-0",
  ]);
});

test("a board that is empty all of a sudden closes nothing, however few jobs it had", async () => {
  for (const titles of [["One"], ["One", "Two", "Three"]]) {
    const world = testCore(env);
    const [board, healthy] = [newBoard(titles), newBoard()];
    await runBoards(world, { [board.key]: board.postings, [healthy.key]: healthy.postings });
    for (let day = 0; day < 5; day++) {
      world.clock.advance(DAY);
      const { statuses, run } = await runBoards(world, {
        [board.key]: [],
        [healthy.key]: healthy.postings,
      });
      expect(statuses).toEqual({ [board.key]: "degraded", [healthy.key]: "ok" });
      expect(run).toBe("partial");
    }
    expect(await titlesOf(world, board)).toEqual(titles.sort());
    expect(await titlesOf(world, healthy)).toEqual(["One"]);
  }
});

test("a board without open jobs may be empty", async () => {
  const world = testCore(env);
  const board = newBoard();
  expect((await runBoards(world, { [board.key]: [] })).run).toBe("ok");
});

test("a real hiring freeze closes the last jobs after 60 days", async () => {
  const world = testCore(env);
  const board = newBoard();
  await runBoards(world, { [board.key]: board.postings });
  world.clock.advance(59 * DAY);
  await runBoards(world, { [board.key]: [] });
  expect(await titlesOf(world, board)).toEqual(["One"]);
  world.clock.advance(DAY);
  await runBoards(world, { [board.key]: [] });
  expect(await titlesOf(world, board)).toEqual([]);
});

test("a board that is cut off closes nothing", async () => {
  const world = testCore(env);
  const titles = Array.from({ length: 6 }, (_, n) => `Job ${n}`);
  const board = newBoard(titles);
  await runBoards(world, { [board.key]: { postings: board.postings, skipped: 24 } });
  for (let day = 0; day < 4; day++) {
    world.clock.advance(DAY);
    const cutOff = { postings: board.postings.slice(0, 1), skipped: 10 };
    const { statuses } = await runBoards(world, { [board.key]: cutOff });
    expect(statuses).toEqual({ [board.key]: "degraded" });
  }
  expect(await titlesOf(world, board)).toEqual(titles);
});

test("a job that a board still has isn't closed because we can't read it", async () => {
  const world = testCore(env);
  const titles = Array.from({ length: 10 }, (_, n) => `Job ${n}`);
  const board = newBoard(titles);
  const rest = board.postings.slice(1);
  await runBoards(world, { [board.key]: board.postings });
  for (let day = 0; day < 4; day++) {
    world.clock.advance(DAY);
    const { statuses } = await runBoards(world, { [board.key]: { postings: rest, invalid: 1 } });
    expect(statuses, "one of ten is no reason to doubt the board").toEqual({ [board.key]: "ok" });
  }
  expect(await titlesOf(world, board)).toEqual(titles);
  // From here on the board can be read, and the job has really gone.
  for (let day = 0; day < 2; day++) {
    expect(await titlesOf(world, board)).toEqual(titles);
    world.clock.advance(DAY);
    await runBoards(world, { [board.key]: rest });
  }
  expect(await titlesOf(world, board)).toEqual(titles.slice(1));
});

test("a board that is cut off by less than half closes many jobs only if it says so twice", async () => {
  const world = testCore(env);
  const titles = Array.from({ length: 26 }, (_, n) => `Job ${n + 10}`);
  const board = newBoard(titles);
  await runBoards(world, { [board.key]: { postings: board.postings, skipped: 60 } });
  world.clock.advance(DAY);
  const cutOff = { postings: board.postings.slice(0, 11), skipped: 39 };
  await runBoards(world, { [board.key]: cutOff });
  world.clock.advance(DAY);
  await runBoards(world, { [board.key]: board.postings });
  expect(await titlesOf(world, board)).toEqual(titles);
});

test("a board that fails is alone in it, and closes nothing", async () => {
  const world = testCore(env);
  const [broken, healthy] = [newBoard(["One", "Two"]), newBoard(["One", "Two"])];
  await runBoards(world, { [broken.key]: broken.postings, [healthy.key]: healthy.postings });
  for (let day = 0; day < 3; day++) {
    world.clock.advance(DAY);
    const { statuses } = await runBoards(world, {
      [broken.key]: { postings: [], problem: "http_404" },
      [healthy.key]: healthy.postings.slice(1),
    });
    expect(statuses).toEqual({ [broken.key]: "failed", [healthy.key]: "ok" });
  }
  expect(await titlesOf(world, broken)).toEqual(["One", "Two"]);
  expect(await titlesOf(world, healthy)).toEqual(["Two"]);
});

test("a posting that comes back after two runs without it is the same job", async () => {
  const world = testCore(env);
  const board = newBoard(["Gone", "Staying"]);
  const without = { [board.key]: board.postings.slice(1) };
  await runBoards(world, { [board.key]: board.postings });
  const id = (await listAllJobs(world, { query: `${board.companyName} gone` }))[0]?.id;
  world.clock.advance(DAY);
  await runBoards(world, without);
  expect(await titlesOf(world, board)).toEqual(["Gone", "Staying"]);
  world.clock.advance(DAY);
  await runBoards(world, without);
  expect(await titlesOf(world, board)).toEqual(["Staying"]);
  world.clock.advance(DAY);
  await runBoards(world, { [board.key]: board.postings });
  expect(await listAllJobs(world, { query: `${board.companyName} gone` })).toMatchObject([{ id }]);
});

test("a board under a new slug takes over the jobs of the old one", async () => {
  const world = testCore(env);
  const [old, renamed] = [newBoard(["One", "Two"]), newBoard()];
  await runBoards(world, { [old.key]: old.postings });
  const before = await listAllJobs(world, { query: old.companyName });
  world.clock.advance(DAY);
  await runBoards(world, {
    [renamed.key]: old.postings.map((one) => ({ ...one, sourceId: `new-${one.sourceId}` })),
  });
  const after = await listAllJobs(world, { query: old.companyName });
  expect(after.map(({ id }) => id).sort()).toEqual(before.map(({ id }) => id).sort());
  expect(after.flatMap(({ alsoOn }) => alsoOn)).toEqual([]);
});

const salary = { salaryMin: 50_000, salaryCurrency: "EUR", salaryPeriod: "year" } as const;
const inMilan = {
  workMode: "hybrid",
  eligibleCountries: null,
  city: "Milano",
  country: "IT",
} as const;

test.each(["the feed", "the board"])(
  "a job is shown from the employer's posting, also when %s had it first",
  async (first) => {
    const world = testCore(env);
    const [board, feed] = [newBoard(["One"], inMilan), newSource()];
    const [employers] = board.postings as [NormalizedPosting];
    // Richer, and still not the employer's own.
    const listed = makePosting({
      ...employers,
      ...salary,
      sourceId: "7",
      url: "https://feed.example/7",
    });
    const readBoard = () => runBoards(world, { [board.key]: board.postings });
    if (first === "the board") await readBoard();
    await runSource(world, feed, [listed]);
    if (first === "the feed") await readBoard();
    expect(await listAllJobs(world, { query: board.companyName })).toMatchObject([
      {
        attribution: {
          source: `${board.key.replace("ashby:", "")} · via Ashby`,
          url: employers.url,
          rel: "nofollow noopener",
        },
        applyUrl: employers.applyUrl,
        alsoOn: [{ source: feed, url: listed.url }],
      },
    ]);
  },
);

test("the feed's posting takes over when the employer's closes", async () => {
  const world = testCore(env);
  const [board, feed] = [newBoard(["One", "Two"], inMilan), newSource()];
  const [first, second] = board.postings as [NormalizedPosting, NormalizedPosting];
  const listed = makePosting({ ...first, url: "https://feed.example/8" });
  await runBoards(world, { [board.key]: board.postings });
  await runSource(world, feed, [listed]);
  await runBoards(world, { [board.key]: { postings: [second], closeAfterMissedRuns: 1 } });
  expect(await listAllJobs(world, { query: `${board.companyName} one` })).toMatchObject([
    { attribution: { source: feed, url: listed.url }, alsoOn: [] },
  ]);
});

test("a remote job on a board is the feed's job for the same country, and no other", async () => {
  const world = testCore(env);
  const remote = { workMode: "remote", eligibleCountries: ["IT"] } as const;
  const board = newBoard(["One"], {
    ...remote,
    eligibleCountries: ["IT"],
    locationText: "Milan",
    city: "Milan",
    country: "IT",
  });
  const { companyName } = board;
  await runBoards(world, { [board.key]: board.postings });
  await runSource(world, newSource(), [
    makePosting({ companyName, title: "One", eligibleCountries: ["IT"], locationText: "Italy" }),
  ]);
  for (const other of [
    { eligibleCountries: ["IT", "FR"], locationText: "Italy, France" },
    { eligibleCountries: [], locationText: "Anywhere" },
    { eligibleCountries: ["IT"], locationText: "Turin, Italy" }, // a feed's half-known place
  ])
    await runSource(world, newSource(), [makePosting({ companyName, title: "One", ...other })]);
  const found = await listAllJobs(world, { query: companyName });
  expect(found.map(({ alsoOn }) => alsoOn.length).sort()).toEqual([0, 0, 0, 1]);
});
