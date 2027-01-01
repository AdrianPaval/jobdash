import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import {
  extractAllSkills,
  makePosting,
  newSource,
  roleId,
  runSource,
  skillIds,
  testCore,
  type TestCore,
} from "../testing/index";

const DAY = 24 * 60 * 60 * 1000;
/** Every test has a day of its own, more than 90 days from the others', so that it sees only its jobs. */
let worlds = 0;
const newWorld = () =>
  testCore(env, { now: new Date(Date.parse("2020-06-15T03:17:00Z") + ++worlds * 200 * DAY) });
const today = ({ clock }: TestCore) => new Date(clock.now()).toISOString().slice(0, 10);

type Stat = { value: number; n: number };
/** One number as it is stored. Undefined when there is none. */
async function stat(day: string, metric: string, scope: string, role: number, skill = 0) {
  const row = await env.DB.prepare(
    `SELECT value, sample_size AS n FROM market_stat
     WHERE metric = ? AND scope = ? AND role_id = ? AND day = ? AND skill_id = ?`,
  )
    .bind(metric, scope, role, day, skill)
    .first<Stat>();
  return row ?? undefined;
}
const rowsOn = async (day: string) =>
  (await env.DB.prepare("SELECT * FROM market_stat WHERE day = ?").bind(day).all()).results;
const isComplete = async (day: string) =>
  (await env.DB.prepare("SELECT completed_at FROM market_day WHERE day = ?")
    .bind(day)
    .first("completed_at")) !== null;

/** What the AI step will write (issue #13). */
const readByAi = (title: string, company: string, city: string, importance: string) =>
  env.DB.batch([
    env.DB.prepare(
      `UPDATE job_skill SET importance = ?4 WHERE job_id IN (SELECT p.job_id FROM posting p
       JOIN company c ON c.id = p.company_id WHERE p.title = ?1 AND c.name = ?2 AND p.city = ?3)`,
    ).bind(title, company, city, importance),
    env.DB.prepare(
      `UPDATE job SET skills_status = 'done' WHERE id IN (SELECT p.job_id FROM posting p
       JOIN company c ON c.id = p.company_id WHERE p.title = ?1 AND c.name = ?2 AND p.city = ?3)`,
    ).bind(title, company, city),
  ]);

const inCity = (city: string) => ({
  ...{ city, country: "IT", locationText: `${city}, IT` },
  eligibleCountries: ["IT"],
});

test("ADR 0025's example: two requisitions, React at 1.5, and one that says it is required", async () => {
  const world = newWorld();
  const title = "Frontend Developer";
  const react = "<p>We use React.</p>";
  await runSource(world, newSource(), [
    makePosting({ title, companyName: "Acme", descriptionHtml: react, ...inCity("Milano") }),
    makePosting({ title, companyName: "Acme", descriptionHtml: react, ...inCity("Roma") }),
    makePosting({ title, companyName: "Second", descriptionHtml: react }),
  ]);
  await extractAllSkills(world);
  await readByAi(title, "Acme", "Milano", "required");
  await readByAi(title, "Acme", "Roma", "preferred");
  await runSource(world, newSource(), [
    makePosting({ title, companyName: "Third", descriptionHtml: react }),
  ]); // its skills aren't read yet

  const day = today(world);
  await world.core.system().ingest.aggregate(day);
  const [role, [skill = 0]] = [
    await roleId(world, "front-end-developer"),
    await skillIds(world, "react"),
  ];
  for (const id of [role, 0]) {
    expect(await stat(day, "pool_size", "remote", id)).toEqual({ value: 2, n: 2 });
    expect(await stat(day, "skill_demand", "remote", id, skill)).toEqual({ value: 1.5, n: 2 });
    expect(await stat(day, "skill_share", "remote", id, skill)).toEqual({ value: 1, n: 2 });
    expect(await stat(day, "skill_required_share", "remote", id, skill)).toEqual({
      value: 1,
      n: 1,
    });
  }
});

test("one job posted in five cities counts once, in every scope that one of them is in", async () => {
  const world = newWorld();
  const title = "Data Engineer";
  await runSource(world, newSource(), [
    ...["Milano", "Roma", "Torino", "Bari"].map((city) =>
      makePosting({ title, workMode: "hybrid", ...inCity(city) }),
    ),
    makePosting({ title, eligibleCountries: ["US"], locationText: "USA" }),
  ]);
  await extractAllSkills(world);
  const day = today(world);
  await world.core.system().ingest.aggregate(day);
  const role = await roleId(world, "data-engineer");
  const sizes = Object.fromEntries(
    await Promise.all(
      ["remote", "italy", "global", "remote_italy_ok"].map(async (scope) => [
        scope,
        (await stat(day, "pool_size", scope, role))?.value,
      ]),
    ),
  ) as unknown;
  // No single one of them is both remote and open to Italy.
  expect(sizes).toEqual({ remote: 1, italy: 1, global: 1, remote_italy_ok: undefined });
});

test("a skill weighs by its kind, and without the AI step nothing is said about required", async () => {
  const world = newWorld();
  await runSource(world, newSource(), [
    makePosting({ title: "QA Engineer", descriptionHtml: "<p>Selenium, and teamwork.</p>" }),
    makePosting({ title: "QA Engineer", companyName: "Other", descriptionHtml: "<p>Boats.</p>" }),
  ]);
  await extractAllSkills(world);
  const day = today(world);
  await world.core.system().ingest.aggregate(day);
  const [selenium = 0, teamwork = 0] = await skillIds(world, "selenium", "teamwork");
  expect(await stat(day, "skill_demand", "remote", 0, selenium)).toEqual({ value: 0.5, n: 2 });
  expect(await stat(day, "skill_demand", "remote", 0, teamwork)).toEqual({ value: 0.125, n: 2 });
  expect(await stat(day, "skill_share", "remote", 0, teamwork)).toEqual({ value: 0.5, n: 2 });
  expect(await stat(day, "skill_required_share", "remote", 0, selenium)).toBeUndefined();
});

test("a day is about the 90 days up to it, closed jobs included, whenever it is worked out", async () => {
  const world = newWorld();
  const { ingest } = world.core.system();
  const source = newSource();
  const start = world.clock.now();
  const dayAfter = (days: number) => new Date(start + days * DAY).toISOString().slice(0, 10);
  const closing = makePosting({ title: "DevOps Engineer" });
  await runSource(world, source, [closing]);
  world.clock.advance(DAY);
  await runSource(world, source, [], { closed: [closing.sourceId] });
  const later = makePosting({ title: "DevOps Engineer", companyName: "Later" });
  await runSource(world, source, [later]);
  await extractAllSkills(world);

  const sizeOn = async (days: number) => {
    await ingest.aggregate(dayAfter(days));
    return (await stat(dayAfter(days), "pool_size", "global", 0))?.value;
  };
  expect(await sizeOn(-1), "before we saw any").toBeUndefined();
  expect(await sizeOn(0)).toBe(1);
  expect(await sizeOn(1)).toBe(2);
  expect(await sizeOn(89)).toBe(2);
  expect(await sizeOn(90)).toBe(1);
  expect(await sizeOn(91)).toBeUndefined();
});

test("the same day twice gives the same rows, and what is gone since doesn't stay", async () => {
  const world = newWorld();
  const { ingest } = world.core.system();
  const source = newSource();
  const posting = makePosting({
    title: "Product Designer",
    descriptionHtml: "<p>Figma and prototyping.</p>",
  });
  await runSource(world, source, [posting]);
  await extractAllSkills(world);
  const day = today(world);
  await ingest.aggregate(day);
  const first = await rowsOn(day);
  expect(first.length).toBeGreaterThan(0);
  await ingest.aggregate(day);
  expect(await rowsOn(day)).toEqual(first);

  await env.DB.prepare(
    "UPDATE job SET skills_status = 'pending' WHERE id IN (SELECT job_id FROM posting WHERE source_key = ?)",
  )
    .bind(source)
    .run();
  await ingest.aggregate(day);
  // How many are open, and what they pay, doesn't depend on their skills.
  const left = (await rowsOn(day)).map(({ metric }) => metric);
  expect([...new Set(left)].sort()).toEqual(["open_jobs", "salary_disclosed_share"]);
});

test("only the 50 skills in most demand are kept for a role, the same ones in each metric", async () => {
  const world = newWorld();
  const { results } = await env.DB.prepare(
    "SELECT id, category FROM skill WHERE retired_at IS NULL ORDER BY id",
  ).all<{ id: number; category: string }>();
  const full = results.filter(({ category }) => category === "tool" || category === "practice");
  const soft = results.filter(({ category }) => category === "soft_skill");
  await runSource(world, newSource(), [makePosting({ title: "Security Engineer" })]);
  await extractAllSkills(world);
  const [asked, dropped] = [full.slice(0, 50), [...full.slice(50, 52), ...soft.slice(0, 5)]];
  expect(asked).toHaveLength(50);
  const insert = env.DB.prepare(
    `INSERT OR REPLACE INTO job_skill (job_id, skill_id, importance, method, mention, weight)
     SELECT max(id), ?, 'unspecified', 'dict', 'x', 1 FROM job`,
  );
  await env.DB.batch([...asked, ...dropped].map(({ id }) => insert.bind(id)));
  const day = today(world);
  await world.core.system().ingest.aggregate(day);
  for (const metric of ["skill_demand", "skill_share"]) {
    const rows = await env.DB.prepare(
      `SELECT skill_id AS id FROM market_stat
       WHERE metric = ? AND day = ? AND scope = 'global' AND role_id = 0 ORDER BY skill_id`,
    )
      .bind(metric, day)
      .all<{ id: number }>();
    expect(rows.results.map(({ id }) => id)).toEqual(asked.map(({ id }) => id));
  }
});

test("a day is complete only once it is closed, and names the sources that failed on it", async () => {
  const world = newWorld();
  const { ingest } = world.core.system();
  const [fine, broken, repaired] = [newSource(), newSource(), newSource()];
  await runSource(world, fine, [makePosting({ title: "Data Analyst" })]);
  await runSource(world, broken, [], { problem: "http_503" });
  await runSource(world, repaired, [], { problem: "http_503" });
  await runSource(world, repaired, [makePosting({ title: "Data Analyst" })]);
  const day = today(world);
  await ingest.aggregate(day);
  const stored = await env.DB.prepare(
    "SELECT degraded_sources, metric_versions FROM market_day WHERE day = ?",
  )
    .bind(day)
    .first<{ degraded_sources: string; metric_versions: string }>();
  expect(JSON.parse(stored?.degraded_sources ?? "")).toEqual([broken]);
  expect(JSON.parse(stored?.metric_versions ?? "")).toEqual({
    pool_size: 1,
    skill_demand: 1,
    skill_share: 1,
    skill_required_share: 1,
    new_jobs: 1,
    open_jobs: 1,
    salary_p25: 1,
    salary_p50: 1,
    salary_p75: 1,
    salary_disclosed_share: 1,
  });
  expect(await isComplete(day)).toBe(true);
  await ingest.openDay(day);
  expect(await isComplete(day)).toBe(false);
});

test("the first run fills in every day since the first job, and later ones only what is missing", async () => {
  const world = newWorld();
  const { ingest } = world.core.system();
  const source = newSource();
  const start = world.clock.now();
  const daysAfter = (...days: number[]) =>
    days.map((n) => new Date(start + n * DAY).toISOString().slice(0, 10));
  expect(await ingest.daysToAggregate(), "no job yet").toEqual(daysAfter(0));
  await runSource(world, source, [makePosting()]);
  world.clock.advance(9 * DAY);
  const days = await ingest.daysToAggregate();
  expect(days).toEqual(daysAfter(0, 1, 2, 3, 4, 5, 6, 7, 8, 9));
  for (const day of days.filter((one) => one !== days[4])) await ingest.aggregate(day);
  expect(await ingest.daysToAggregate(), "today always").toEqual(daysAfter(4, 9));
  await ingest.openDay(days[2] ?? "");
  expect(await ingest.daysToAggregate()).toEqual(daysAfter(2, 4, 9));
  await ingest.closeDay(days[2] ?? "");
  await env.DB.prepare(
    "UPDATE market_day SET metric_versions = json_set(metric_versions, '$.pool_size', 0) WHERE day = ?",
  )
    .bind(days[3])
    .run();
  expect(await ingest.daysToAggregate(), "counted in another way").toEqual(daysAfter(3, 4, 9));
  world.clock.advance(100 * DAY);
  await runSource(world, source, [makePosting()]);
  expect(await ingest.daysToAggregate(), "nothing older than the pool").toEqual(daysAfter(109));
});
