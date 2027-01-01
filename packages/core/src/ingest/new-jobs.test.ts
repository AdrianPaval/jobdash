import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { makePosting, newSource, runSource, testCore, type TestCore } from "../testing/index";

const DAY = 24 * 60 * 60 * 1000;
/** Every test has days of its own, and closes its jobs, so that the next one doesn't count them. */
let worlds = 0;
const newWorld = () =>
  testCore(env, { now: new Date(Date.parse("2020-06-15T03:17:00Z") + ++worlds * 400 * DAY) });
const today = ({ clock }: TestCore) => new Date(clock.now()).toISOString().slice(0, 10);

/** What is stored for all roles. Nothing is stored for none. */
async function count(world: TestCore, metric: string, scope = "global", day = today(world)) {
  await world.core.system().ingest.aggregate(day);
  const row = await env.DB.prepare(
    `SELECT value FROM market_stat
     WHERE metric = ? AND scope = ? AND role_id = 0 AND day = ? AND bucket = ''`,
  )
    .bind(metric, scope, day)
    .first<number>("value");
  return row ?? 0;
}
/** A source that has run before, so that what it brings from now on is new. */
async function knownSource(world: TestCore) {
  const source = newSource();
  await runSource(world, source, []);
  return source;
}
const close = (world: TestCore, source: string, postings: { sourceId: string }[]) =>
  runSource(world, source, [], { closed: postings.map(({ sourceId }) => sourceId) });

test("what a new source already lists isn't new, and what it brings the next day is", async () => {
  const world = newWorld();
  const known = await knownSource(world);
  const first = makePosting({ companyName: "Known" });
  await runSource(world, known, [first]);
  const source = newSource();
  const backlog = ["One", "Two", "Three"].map((companyName) => makePosting({ companyName }));
  await runSource(world, source, backlog);
  expect(await count(world, "new_jobs")).toBe(1);
  expect(await count(world, "open_jobs")).toBe(4);

  world.clock.advance(DAY);
  const fresh = makePosting({ companyName: "Four" });
  await runSource(world, source, [...backlog, fresh]);
  expect(await count(world, "new_jobs")).toBe(1);
  expect(await count(world, "open_jobs")).toBe(5);
  await close(world, source, [...backlog, fresh]);
  await close(world, known, [first]);
});

test("the same opening is new once in 90 days, in one city or in two", async () => {
  const world = newWorld();
  const source = await knownSource(world);
  const inCity = (city: string) =>
    makePosting({
      workMode: "hybrid",
      city,
      country: "IT",
      locationText: `${city}, IT`,
      eligibleCountries: ["IT"],
    });
  const [milan, rome, turin] = [inCity("Milano"), inCity("Roma"), inCity("Torino")];
  await runSource(world, source, [milan, rome]);
  expect(await count(world, "new_jobs")).toBe(1);
  expect(await count(world, "new_jobs", "italy")).toBe(1);
  expect(await count(world, "new_jobs", "remote")).toBe(0);
  world.clock.advance(3 * DAY);
  await runSource(world, source, [turin]);
  expect(await count(world, "new_jobs"), "the same one in another city").toBe(0);
  await close(world, source, [milan, rome, turin]);

  world.clock.advance(91 * DAY);
  const again = inCity("Milano");
  await runSource(world, source, [again]);
  expect(await count(world, "new_jobs"), "a new opening, months later").toBe(1);
  await close(world, source, [again]);
});

test("a job is open until the day it closes, whenever that day is worked out", async () => {
  const world = newWorld();
  const source = await knownSource(world);
  const posting = makePosting();
  await runSource(world, source, [posting]);
  const first = today(world);
  world.clock.advance(2 * DAY);
  const last = today(world);
  await close(world, source, [posting]);
  expect(await count(world, "open_jobs", "global", first)).toBe(1);
  expect(await count(world, "open_jobs", "global", last)).toBe(0);
});

test("after 90 days a week keeps its Monday, with the sum of its new jobs, however often it runs", async () => {
  const world = newWorld();
  const { ingest } = world.core.system();
  // To a Monday.
  world.clock.advance(((8 - new Date(world.clock.now()).getUTCDay()) % 7) * DAY);
  const source = await knownSource(world);
  const monday = today(world);
  const perDay = [2, 0, 3, 1, 0, 0, 4, 5]; // the last one is the next Monday
  const made = [];
  for (const [n, jobs] of perDay.entries()) {
    const postings = Array.from({ length: jobs }, (_, m) =>
      makePosting({ companyName: `Day ${n} ${m}` }),
    );
    made.push(...postings);
    await runSource(world, source, postings);
    await ingest.aggregate(today(world));
    world.clock.advance(DAY);
  }
  await close(world, source, made);
  const rows = async () =>
    (
      await env.DB.prepare(
        `SELECT metric, day, bucket, value, sample_size AS n FROM market_stat
         WHERE metric IN ('new_jobs', 'open_jobs', 'pool_size') AND scope = 'remote' AND role_id = 0
           AND day BETWEEN ?1 AND date(?1, '+7 days') ORDER BY metric, day`,
      )
        .bind(monday)
        .all()
    ).results;

  // The week's Sunday is the day of 90 days ago.
  world.clock.advance(Date.parse(monday) + 96 * DAY - Date.parse(today(world)));
  // Earlier tests left weeks of their own.
  expect(await ingest.weeksToRollUp(), "90 days ago is still needed").not.toContain(monday);
  world.clock.advance(DAY);
  expect(await ingest.weeksToRollUp()).toContain(monday);
  const nextMonday = new Date(Date.parse(monday) + 7 * DAY).toISOString().slice(0, 10);
  const expected = [
    { metric: "new_jobs", day: monday, bucket: "week", value: 10, n: 10 },
    { metric: "new_jobs", day: nextMonday, bucket: "", value: 5, n: 5 },
    { metric: "open_jobs", day: monday, bucket: "", value: 2, n: 2 },
    { metric: "open_jobs", day: nextMonday, bucket: "", value: 15, n: 15 },
  ];
  for (let time = 1; time <= 2; time++) {
    await ingest.rollUpWeek(monday);
    expect((await rows()).filter(({ metric }) => metric !== "pool_size")).toEqual(expected);
  }
  expect(await ingest.weeksToRollUp()).not.toContain(monday);
  const left = await env.DB.prepare(
    "SELECT count(*) AS n FROM market_stat WHERE day > ? AND day < ?",
  )
    .bind(monday, nextMonday)
    .first("n");
  expect(left).toBe(0);
});
