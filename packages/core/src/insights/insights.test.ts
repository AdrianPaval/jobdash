import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import {
  extractAllSkills,
  makeActor,
  makeCv,
  makePosting,
  newSource,
  roleId,
  runSource,
  testCore,
  type TestCore,
} from "../testing/index";

const DAY = 24 * 60 * 60 * 1000;
const REMOTE_ITALY = { remote: true, italy: true };
/** The page shows the last complete day, so each test is later than the ones before it. */
let worlds = 0;
const newWorld = () =>
  testCore(env, { now: new Date(Date.parse("2020-06-15T03:17:00Z") + ++worlds * 200 * DAY) });
const dayOf = ({ clock }: TestCore, days = 0) =>
  new Date(clock.now() + days * DAY).toISOString().slice(0, 10);

type Posting = Parameters<typeof makePosting>[0];
/** So many employers looking for the same role. The first of them also ask for some skills. */
const openings = (count: number, title: string, asking: Record<string, number>, values?: Posting) =>
  Array.from({ length: count }, (_, n) =>
    makePosting({
      title,
      companyName: `Employer ${n}`,
      descriptionHtml: `<p>We use ${
        Object.entries(asking)
          .filter(([, jobs]) => n < jobs)
          .map(([name]) => name)
          .join(", ") || "boats"
      }.</p>`,
      ...values,
    }),
  );
async function store(world: TestCore, postings: ReturnType<typeof makePosting>[]) {
  await runSource(world, newSource(), postings);
  await extractAllSkills(world);
}
const market = async (world: TestCore, input: { roleId?: number; scope?: typeof REMOTE_ITALY }) => {
  const actor = await makeActor(world);
  const answer = await world.core.as(actor).insights.market({ scope: REMOTE_ITALY, ...input });
  if (!answer.ok) throw new Error(answer.error.code);
  return answer.value;
};

test("there is nothing to show before a first day is complete", async () => {
  const world = newWorld();
  await store(world, openings(30, "QA Engineer", {}));
  expect(await market(world, {})).toBeNull();
  const { ingest } = world.core.system();
  await ingest.openDay(dayOf(world));
  await ingest.aggregateScope({ day: dayOf(world), scope: "remote_italy_ok" });
  expect(await market(world, {})).toBeNull();
  await ingest.closeDay(dayOf(world));
  expect(await market(world, {})).toMatchObject({ asOf: dayOf(world), pool: { n: 30 } });
});

test("a role's skills come in order of demand, with the share of jobs that ask for each", async () => {
  const world = newWorld();
  // Teamwork is asked for the most, and weighs a quarter of what a tool does.
  const asking = { React: 24, TypeScript: 12, teamwork: 30 };
  await store(world, openings(40, "Frontend Engineer", asking));
  await world.core.system().ingest.aggregate(dayOf(world));
  const role = await roleId(world, "front-end-developer");
  const answer = await market(world, { roleId: role });
  expect(answer).toMatchObject({
    role: { id: role, label: { en: "Front-end Developer" }, jobs: 40 },
    pool: { status: "ok", n: 40 },
    isRequiredKnown: false,
  });
  expect(answer?.skills.map(({ label, share }) => [label.en, share])).toEqual([
    ["React", 0.6],
    ["TypeScript", 0.3],
    ["Teamwork", 0.75],
  ]);
  expect(answer?.skills[0]?.required).toEqual({ status: "insufficient", n: 0 });
});

test("29 jobs say only that they are 29, and where there are enough", async () => {
  const world = newWorld();
  await store(world, [
    ...openings(29, "DevOps Engineer", { Kubernetes: 29 }),
    ...openings(1, "DevOps Engineer", {}, { companyName: "Abroad", eligibleCountries: ["US"] }),
  ]);
  await world.core.system().ingest.aggregate(dayOf(world));
  const role = await roleId(world, "devops-engineer");
  const thin = await market(world, { roleId: role });
  expect(thin).toMatchObject({
    pool: { status: "insufficient", n: 29 },
    minimum: 30,
    skills: [],
    enoughIn: [
      { remote: true, italy: false },
      { remote: false, italy: false },
    ],
  });
  expect(JSON.stringify(thin)).not.toContain("Kubernetes");
  const enough = await market(world, { roleId: role, scope: { remote: true, italy: false } });
  expect(enough).toMatchObject({ pool: { status: "ok", n: 30 } });
  expect(enough?.skills).toContainEqual(
    expect.objectContaining({ label: { en: "Kubernetes", it: "Kubernetes" }, share: 29 / 30 }),
  );
});

test("how often a skill is required needs ten jobs that say so", async () => {
  const world = newWorld();
  await store(world, openings(30, "Data Engineer", { Python: 30, Kafka: 9 }));
  // What the AI step will write (issue #13).
  await env.DB.exec(
    "UPDATE job SET skills_status = 'done' WHERE title = 'Data Engineer'; " +
      "UPDATE job_skill SET importance = 'required' WHERE job_id IN (SELECT id FROM job WHERE title = 'Data Engineer' AND id % 2 = 0)",
  );
  await world.core.system().ingest.aggregate(dayOf(world));
  const answer = await market(world, { roleId: await roleId(world, "data-engineer") });
  expect(answer?.isRequiredKnown).toBe(true);
  const required = Object.fromEntries(
    answer?.skills.map((one) => [one.label.en, one.required]) ?? [],
  );
  expect(required.Python).toEqual({ status: "ok", value: 0.5, n: 30 });
  expect(Object.values(required)).toContainEqual({ status: "insufficient", n: 9 });
});

test("it opens on the active CV's target role, and on all roles without one", async () => {
  const world = newWorld();
  await store(world, openings(30, "Product Manager", {}));
  await world.core.system().ingest.aggregate(dayOf(world));
  const target = await roleId(world, "product-manager");
  const actor = await makeActor(world);
  const { cv, insights } = world.core.as(actor);
  expect(await insights.market({ scope: REMOTE_ITALY })).toMatchObject({
    value: { role: null, cv: null, allJobs: 30, pool: { n: 30 } },
  });
  await cv.update({ id: await makeCv(world, actor), targetRoleId: target });
  const later = world.core.as(actor).insights;
  expect(await later.market({ scope: REMOTE_ITALY })).toMatchObject({
    value: { role: { id: target }, cv: { targetRoleId: target } },
  });
  expect(await later.market({ roleId: 0, scope: REMOTE_ITALY })).toMatchObject({
    value: { role: null, cv: { targetRoleId: target } },
  });
  expect(await later.market({ roleId: 987654, scope: REMOTE_ITALY })).toMatchObject({
    value: { role: null },
  });
});

test("a day that is half written isn't shown, and 90 days of history need no first day", async () => {
  const world = newWorld();
  const { ingest } = world.core.system();
  await store(world, openings(30, "Security Engineer", {}));
  // The other tests' days come before, so this world's first day isn't the first there is.
  await env.DB.exec("DELETE FROM market_day");
  await ingest.aggregate(dayOf(world));
  await ingest.openDay(dayOf(world, 1));
  await ingest.aggregateScope({ day: dayOf(world, 1), scope: "remote_italy_ok" });
  expect(await market(world, {})).toMatchObject({ asOf: dayOf(world), since: dayOf(world) });
  await ingest.aggregate(dayOf(world, 88));
  expect(await market(world, {})).toMatchObject({ asOf: dayOf(world, 88), since: dayOf(world) });
  await ingest.aggregate(dayOf(world, 89));
  expect(await market(world, {})).toMatchObject({ asOf: dayOf(world, 89), since: null });
});
