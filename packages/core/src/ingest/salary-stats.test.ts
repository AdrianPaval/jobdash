import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import {
  extractAllSkills,
  makeActor,
  makePosting,
  roleId,
  runSource,
  newSource,
  testCore,
  type TestCore,
} from "../testing/index";

const DAY = 24 * 60 * 60 * 1000;
/** Every test has a day of its own, more than 90 days from the others', so that it sees only its jobs. */
let worlds = 0;
const newWorld = () =>
  testCore(env, { now: new Date(Date.parse("2020-06-15T03:17:00Z") + ++worlds * 200 * DAY) });
const today = ({ clock }: TestCore) => new Date(clock.now()).toISOString().slice(0, 10);

type Values = Parameters<typeof makePosting>[0];
const euros = (salaryMin: number | null, salaryMax: number | null = null): Values => ({
  ...{ salaryMin, salaryMax },
  ...{ salaryCurrency: "EUR", salaryPeriod: "year" },
});
const inItaly = (city: string): Values => ({
  ...{ city, country: "IT", locationText: `${city}, IT` },
  workMode: "hybrid",
  eligibleCountries: null,
});

/** What the postings of one source come to, in each market, for one role and for all of them. */
async function salariesOf(world: TestCore, postings: Values[], source = newSource()) {
  await runSource(world, source, postings.map(makePosting));
  await extractAllSkills(world);
  await world.core.system().ingest.aggregate(today(world));
  return read(world);
}
async function read(world: TestCore) {
  const { results } = await env.DB.prepare(
    `SELECT metric, scope, role_id, value, sample_size FROM market_stat
     WHERE metric LIKE 'salary%' AND day = ? ORDER BY scope, role_id, metric`,
  )
    .bind(today(world))
    .all<{ metric: string; scope: string; role_id: number; value: number; sample_size: number }>();
  return (scope: string, role = 0) =>
    Object.fromEntries(
      results
        .filter((one) => one.scope === scope && one.role_id === role)
        .map(({ metric, value, sample_size }) => [
          metric.replace("salary_", ""),
          [value, sample_size],
        ]),
    );
}

test("each market has its percentiles, and the share of its jobs that state a salary", async () => {
  const world = newWorld();
  const title = "Data Engineer";
  // The middles of the ranges are 30, 40, 50, 60 and 80 thousand.
  const ranges = [euros(25_000, 35_000), euros(40_000), euros(null, 50_000)];
  const stats = await salariesOf(world, [
    ...[...ranges, euros(50_000, 70_000), euros(80_000)].map((salary, n) => ({
      ...{ title, companyName: `Italian ${n}` },
      ...inItaly("Milano"),
      ...salary,
    })),
    ...[1, 2, 3].map((n) => ({ title, companyName: `Silent ${n}`, ...inItaly("Roma") })),
    { title, companyName: "Remote", ...euros(90_000) },
    { title, companyName: "Abroad", eligibleCountries: ["US"], ...euros(200_000) },
  ]);
  const role = await roleId(world, "data-engineer");
  for (const id of [0, role]) {
    expect(stats("italy_based", id)).toEqual({
      p25: [40_000, 5],
      p50: [50_000, 5],
      p75: [60_000, 5],
      disclosed_share: [0.625, 8],
    });
    expect(stats("remote_italy", id)).toEqual({
      p25: [90_000, 1],
      p50: [90_000, 1],
      p75: [90_000, 1],
      disclosed_share: [1, 1],
    });
  }
});

test("a percentile between two salaries lies between them", async () => {
  const stats = await salariesOf(newWorld(), [
    { companyName: "One", ...euros(20_000) },
    { companyName: "Two", ...euros(40_000) },
  ]);
  expect(stats("remote_italy")).toMatchObject({
    p25: [25_000, 2],
    p50: [30_000, 2],
    p75: [35_000, 2],
  });
});

test("one job in several cities gives one salary, and is in Italy when one of them is", async () => {
  const world = newWorld();
  const stats = await salariesOf(world, [
    { ...inItaly("Milano"), ...euros(40_000) },
    { ...inItaly("Roma"), ...euros(30_000) },
    { ...inItaly("Torino") },
    { ...euros(50_000) }, // remote, and open to Italy
    { eligibleCountries: ["US"], locationText: "USA", ...euros(300_000) },
  ]);
  expect(stats("italy_based")).toEqual({
    p25: [40_000, 1],
    p50: [40_000, 1],
    p75: [40_000, 1],
    disclosed_share: [1, 1],
  });
  expect(stats("remote_italy")).toEqual({});
});

test("RemoteOK's salaries, daily rates and amounts that can't be a year's pay never count", async () => {
  const world = newWorld();
  await salariesOf(
    world,
    [
      { companyName: "From RemoteOK", ...euros(60_000) },
      { companyName: "In RemoteOK's text", descriptionHtml: "<p>Salary: €60,000 a year</p>" },
    ],
    "remoteok",
  );
  const stats = await salariesOf(world, [
    { companyName: "Daily", ...euros(300), salaryPeriod: "day" },
    { companyName: "Low", ...euros(7_999) },
    { companyName: "High", ...euros(400_001) },
  ]);
  expect(stats("remote_italy")).toEqual({ disclosed_share: [0, 5] });
});

test("a salary found in the text counts, and the same day twice gives the same numbers", async () => {
  const world = newWorld();
  const stats = await salariesOf(world, [
    { ...inItaly("Milano"), descriptionHtml: "<p>RAL 30.000-40.000 €</p>" },
  ]);
  expect(stats("italy_based")).toMatchObject({ p50: [35_000, 1], disclosed_share: [1, 1] });
  await world.core.system().ingest.aggregate(today(world));
  expect((await read(world))("italy_based")).toEqual(stats("italy_based"));
});

test("the page gets a range from 30 salaries on, in both markets and even for a small pool", async () => {
  const world = newWorld();
  const scope = { remote: true, italy: true };
  const answer = async () => {
    const found = await world.core.as(await makeActor(world)).insights.market({ scope });
    if (!found.ok || !found.value) throw new Error("No numbers");
    return found.value;
  };
  const paid = (count: number, from: number): Values[] =>
    Array.from({ length: count }, (_, n) => ({
      companyName: `Paying ${from + n}`,
      ...inItaly("Milano"),
      ...euros(40_000),
    }));
  await salariesOf(world, [...paid(29, 0), { companyName: "Remote" }]);
  // One job is both remote and open to Italy, so the pool of the chosen scope has too few.
  expect(await answer()).toMatchObject({
    pool: { status: "insufficient", n: 1 },
    salaries: [
      {
        market: "italy_based",
        range: { status: "insufficient", n: 29 },
        disclosed: { status: "insufficient", n: 29 },
      },
      {
        market: "remote_italy",
        range: { status: "insufficient", n: 0 },
        disclosed: { status: "insufficient", n: 1 },
      },
    ],
  });
  expect(JSON.stringify((await answer()).salaries)).not.toContain("40000");
  await salariesOf(world, paid(1, 29));
  expect((await answer()).salaries[0]).toEqual({
    market: "italy_based",
    range: { status: "ok", p25: 40_000, p50: 40_000, p75: 40_000, n: 30 },
    disclosed: { status: "ok", value: 1, n: 30 },
  });
});
