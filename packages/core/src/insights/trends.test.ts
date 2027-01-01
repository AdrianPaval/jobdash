import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { makeActor, roleId, skillIds, testCore } from "../testing/index";
import { wholeWeeks } from "./weeks";

const SCOPE = { remote: true, italy: true };
const DAY = 24 * 60 * 60 * 1000;
const addDays = (day: string, days: number) =>
  new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);

type Day = {
  pool?: number;
  /** New jobs of the day. */
  added?: number;
  react?: number | null;
  degraded?: string[];
  versions?: Record<string, number>;
};
/** So many days of numbers from a Monday on, for front-end developers. Each test replaces all of them. */
async function market(
  first: string,
  count: number,
  on: (day: string, n: number) => Day = () => ({}),
) {
  const world = testCore(env);
  const role = await roleId(world, "front-end-developer");
  const [react = 0] = await skillIds(world, "react");
  await env.DB.exec("DELETE FROM market_day; DELETE FROM market_stat;");
  const stat = env.DB.prepare(
    `INSERT INTO market_stat (metric, scope, role_id, day, skill_id, bucket, value, sample_size, version)
     VALUES (?, 'remote_italy_ok', ?, ?, ?, '', ?, ?, ?)`,
  );
  const statements = Array.from({ length: count }, (_, n) => {
    const day = addDays(first, n);
    const { pool = 100, added = 1, react: share = 0.5, degraded = [], versions } = on(day, n);
    const all = { pool_size: 1, skill_demand: 1, skill_share: 1, new_jobs: 1, ...versions };
    return [
      env.DB.prepare("INSERT INTO market_day VALUES (?, 1, ?, ?)").bind(
        day,
        JSON.stringify(degraded),
        JSON.stringify(all),
      ),
      stat.bind("pool_size", role, day, 0, pool, pool, 1),
      ...(added > 0 ? [stat.bind("new_jobs", role, day, 0, added, added, all.new_jobs)] : []),
      ...(share === null
        ? []
        : ["skill_share", "skill_demand"].map((metric) =>
            stat.bind(metric, role, day, react, share, pool, all.skill_share),
          )),
    ];
  }).flat();
  for (let from = 0; from < statements.length; from += 90)
    await env.DB.batch(statements.slice(from, from + 90));
  const actor = await makeActor(world);
  const read = async (span: "6m" | "1y" | "all" = "all") => {
    const answer = await world.core
      .as(actor)
      .insights.market({ roleId: role, scope: SCOPE, trends: { span, skillId: react } });
    if (!answer.ok || !answer.value) throw new Error("Nothing to read");
    const { trends, changes } = answer.value;
    return { trends, from: changes?.from, change: changes?.from === null && changes.of[react] };
  };
  return { read, react, role };
}
/** The trends, which the test knows have started. */
const started = async (read: Awaited<ReturnType<typeof market>>["read"], span?: "6m" | "1y") => {
  const { trends } = await read(span);
  if (trends?.status !== "ok") throw new Error("They haven't started");
  return trends;
};

test("production's dates: from 27 December, trends start on 26 January and changes on 27 March", async () => {
  const at = async (last: string) => {
    const first = "2026-12-27";
    const { read } = await market(first, (Date.parse(last) - Date.parse(first)) / DAY + 1);
    return read();
  };
  expect(await at("2027-01-25")).toMatchObject({
    trends: { status: "waiting", from: "2027-01-26" },
    from: "2027-03-27",
  });
  expect(await at("2027-01-26")).toMatchObject({
    trends: {
      status: "ok",
      newJobsAverage: 7,
      newJobs: {
        weeks: ["2026-12-28", "2027-01-04", "2027-01-11", "2027-01-18"].map((week) => ({ week })),
      },
    },
    from: "2027-03-27",
  });
  expect(await at("2027-03-26")).toMatchObject({ from: "2027-03-27", change: false });
  expect(await at("2027-03-27")).toMatchObject({
    from: null,
    change: { status: "ok", value: 0 },
  });
});

test("a week's new jobs are the sum of its days, before and after it is kept by the week", async () => {
  const { read, role } = await market("2026-01-05", 42, (_, n) => ({ added: n % 7 }));
  const before = await started(read);
  expect(before.newJobs.weeks.map(({ number }) => number)).toEqual(
    Array.from({ length: 6 }, () => ({ status: "ok", value: 21 })),
  );
  await testCore(env).core.system().ingest.rollUpWeek("2026-01-12");
  const { results } = await env.DB.prepare(
    "SELECT day, value FROM market_stat WHERE metric = 'new_jobs' AND role_id = ? AND bucket = 'week'",
  )
    .bind(role)
    .all();
  expect(results).toEqual([{ day: "2026-01-12", value: 21 }]);
  expect(await started(read)).toEqual(before);
});

test("a week is a gap when its pool is thin, a day is missing or the skill wasn't asked for", async () => {
  const { read } = await market("2026-01-05", 42, (day) => ({
    pool: day === "2026-01-12" ? 29 : 100,
    react: day === "2026-01-26" ? null : 0.4,
    added: day >= "2026-02-02" && day <= "2026-02-08" ? 0 : 2,
  }));
  await env.DB.exec("UPDATE market_day SET completed_at = NULL WHERE day = '2026-01-21'");
  const { newJobs, newJobsAverage, skill } = await started(read);
  expect(newJobs.weeks.map(({ number }) => number)).toEqual([
    { status: "ok", value: 14 },
    { status: "insufficient", n: 29 },
    { status: "missing" },
    { status: "ok", value: 14 },
    { status: "ok", value: 0 }, // a quiet week isn't a gap
    { status: "ok", value: 14 },
  ]);
  expect(newJobsAverage, "one of the last four is missing").toBeNull();
  expect(skill?.weeks.map(({ number }) => number)).toEqual([
    { status: "ok", value: 0.4 },
    { status: "insufficient", n: 29 },
    { status: "missing" },
    { status: "unranked" },
    { status: "ok", value: 0.4 },
    { status: "ok", value: 0.4 },
  ]);
});

test("a week names the sources that failed in it, so that an outage doesn't pass for less demand", async () => {
  const { read } = await market("2026-01-05", 42, (day) => ({
    added: day === "2026-01-13" ? 0 : 3,
    degraded: { "2026-01-13": ["ashby:fiordo", "jobicy"], "2026-01-14": ["jobicy"] }[day] ?? [],
  }));
  const { newJobs, skill } = await started(read);
  const degraded = [[], ["Jobicy", "fiordo · via Ashby"], [], [], [], []];
  expect(newJobs.weeks.map((week) => week.degraded)).toEqual(degraded);
  expect(skill?.weeks.map((week) => week.degraded)).toEqual(degraded);
});

test("only the metric that changed says since when, and nothing is compared across it", async () => {
  const { read } = await market("2026-01-05", 120, (day) => ({
    react: day < "2026-03-01" ? 0.2 : 0.5,
    versions: day < "2026-03-01" ? { open_jobs: 1 } : { skill_share: 2, open_jobs: 1 },
  }));
  const { newJobs, skill } = await started(read);
  expect(newJobs.changedOn).toEqual([]);
  expect(skill?.changedOn).toEqual(["2026-03-01"]);
  expect((await read()).change).toEqual({ status: "missing" });
});

test("a skill's change is today's share less that of 90 days ago", async () => {
  // The last day is 2026-04-25, and 90 days before it is 2026-01-25.
  const shares = (at: Day) => market("2026-01-05", 111, (day) => (day <= "2026-01-25" ? at : {}));
  const change = async (at: Day) => (await (await shares(at)).read()).change;
  expect(await change({ react: 0.25 })).toEqual({ status: "ok", value: 0.25 });
  expect(await change({ react: null })).toEqual({ status: "unranked" });
  expect(await change({ pool: 29 })).toEqual({ status: "insufficient", n: 29 });

  const { read } = await shares({ react: 0.25 });
  await env.DB.exec("UPDATE market_day SET completed_at = NULL WHERE day = '2026-01-25'");
  expect((await read()).change, "the day before stands in").toMatchObject({ value: 0.25 });
  await env.DB.exec(
    "UPDATE market_day SET completed_at = NULL WHERE day BETWEEN '2026-01-19' AND '2026-01-25'",
  );
  expect((await read()).change).toEqual({ status: "missing" });
});

test("the span limits the weeks, and nobody else is given any", async () => {
  const { read, role } = await market("2025-01-06", 420);
  expect((await started(read, "6m")).newJobs.weeks).toHaveLength(26);
  expect((await started(read, "1y")).newJobs.weeks).toHaveLength(52);
  const all = (await started(read)).newJobs.weeks;
  expect(all).toHaveLength(60);
  expect([all[0]?.week, all[59]?.week]).toEqual(["2025-01-06", "2026-02-23"]);
  const world = testCore(env);
  const plain = await world.core
    .as(await makeActor(world))
    .insights.market({ roleId: role, scope: SCOPE });
  expect(plain).toMatchObject({ ok: true, value: { trends: null, changes: null } });
});

test("only whole weeks count", () => {
  // 2027-01-04 is a Monday.
  expect(wholeWeeks("2027-01-04", "2027-01-10")).toEqual(["2027-01-04"]);
  expect(wholeWeeks("2027-01-05", "2027-01-17")).toEqual(["2027-01-11"]);
  expect(wholeWeeks("2027-01-04", "2027-01-09")).toEqual([]);
});
