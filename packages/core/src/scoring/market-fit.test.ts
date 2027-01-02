import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import type { Actor } from "../access/index";
import { PERSONA } from "../sandbox/persona";
import {
  buildFixtureHistory,
  catalogStatements,
  extractAllSkills,
  makeActor,
  makeCv,
  makeExternal,
  makePosting,
  newSource,
  roleId,
  runSource,
  skillIds,
  testCore,
  type TestCore,
} from "../testing/index";

const DAY = 24 * 60 * 60 * 1000;
const REMOTE_ITALY = { remote: true, italy: true };
/** The last complete day is what counts, so each test is later than the ones before it. */
let worlds = 0;
const newWorld = () =>
  testCore(env, { now: new Date(Date.parse("2020-06-15T03:17:00Z") + ++worlds * 200 * DAY) });
const today = ({ clock }: TestCore) => new Date(clock.now()).toISOString().slice(0, 10);

/** So many employers looking for the same role. The first of them ask for each skill. */
async function openings(
  world: TestCore,
  { count, title, asking }: { count: number; title: string; asking: Record<string, number> },
) {
  const postings = Array.from({ length: count }, (_, n) =>
    makePosting({
      title,
      companyName: `Employer ${n}`,
      descriptionHtml: `<p>We use ${
        Object.entries(asking)
          .filter(([, jobs]) => n < jobs)
          .map(([name]) => name)
          .join(", ") || "boats"
      }.</p>`,
    }),
  );
  await runSource(world, newSource(), postings);
  await extractAllSkills(world);
  await world.core.system().ingest.aggregate(today(world));
}
async function aimedAt(world: TestCore, actor: Actor, slug: string | null, skills: string[] = []) {
  const id = await makeCv(world, actor, { skills });
  if (slug) await world.core.as(actor).cv.update({ id, targetRoleId: await roleId(world, slug) });
  return id;
}
const fitWith = async (world: TestCore, actor: Actor, cvId: string, scope = REMOTE_ITALY) => {
  const answer = await world.core.as(actor).scoring.marketFit({ cvId, scope });
  if (!answer.ok) throw new Error(answer.error.code);
  return answer.value;
};
const okWith = async (...input: Parameters<typeof fitWith>) => {
  const found = await fitWith(...input);
  if (found.status !== "ok") throw new Error(found.status);
  const names = (isOnCv: boolean) =>
    found.skills
      .filter((one) => one.isOnCv === isOnCv)
      .map(({ label, share }) => [label.en, share]);
  return { ...found, gaps: names(false), held: names(true) };
};

const ASKING = { React: 24, TypeScript: 12, teamwork: 30, Docker: 16 };

test("the figure and the gaps, in order of demand, each with its share of jobs", async () => {
  const world = newWorld();
  const actor = await makeActor(world);
  await openings(world, { count: 40, title: "Frontend Engineer", asking: ASKING });
  const cvId = await aimedAt(world, actor, "front-end-developer", ["react", "python"]);
  const found = await okWith(world, actor, cvId);
  // React 0.6 of React 0.6, Docker 0.4, TypeScript 0.3 and teamwork 0.75 × 0.25.
  expect(found.fit).toEqual({ percent: 40, covered: 1, of: 4 });
  expect(found.role).toMatchObject({ jobs: 40, label: { en: "Front-end Developer" } });
  expect(found.held).toEqual([["React", 0.6]]);
  expect(found.gaps).toEqual([
    ["Docker", 0.4],
    ["TypeScript", 0.3],
    ["Teamwork", 0.75],
  ]);
});

test("a skill that is added is covered, and one that is removed is a gap again", async () => {
  const world = newWorld();
  const actor = await makeActor(world);
  await openings(world, { count: 40, title: "Frontend Engineer", asking: ASKING });
  const cvId = await aimedAt(world, actor, "front-end-developer", ["react"]);
  const [react = 0, typescript = 0] = await skillIds(world, "react", "typescript");
  const { cv } = world.core.as(actor);
  const skill = (skillId: number) => ({ skillId, years: null, level: null });
  await cv.update({ id: cvId, setSkills: [skill(typescript)] });
  expect((await okWith(world, actor, cvId)).fit).toEqual({ percent: 61, covered: 2, of: 4 });
  await cv.update({ id: cvId, removeSkills: [react] });
  const after = await okWith(world, actor, cvId);
  expect(after.fit).toEqual({ percent: 20, covered: 1, of: 4 });
  expect(after.gaps[0]).toEqual(["React", 0.6]);
});

test("without enough jobs or a role it says why, and never the figure", async () => {
  const world = newWorld();
  const actor = await makeActor(world);
  await openings(world, { count: 29, title: "DevOps Engineer", asking: { Kubernetes: 29 } });
  const thin = await fitWith(
    world,
    actor,
    await aimedAt(world, actor, "devops-engineer", ["kubernetes"]),
  );
  expect(thin).toMatchObject({
    status: "insufficient",
    role: { jobs: 29 },
    minimum: 30,
    enoughIn: [],
  });
  expect(JSON.stringify(thin)).not.toMatch(/percent|Kubernetes/);
  expect(await fitWith(world, actor, await aimedAt(world, actor, null))).toEqual({
    status: "no_role",
  });
  await env.DB.exec("DELETE FROM market_day");
  expect(await fitWith(world, actor, await aimedAt(world, actor, "devops-engineer"))).toEqual({
    status: "no_day",
  });
});

test("the insights give the same figure for the same role and scope, and none for another role", async () => {
  const world = newWorld();
  const actor = await makeActor(world);
  await openings(world, { count: 40, title: "Frontend Engineer", asking: ASKING });
  const cvId = await aimedAt(world, actor, "front-end-developer", ["react", "teamwork"]);
  for (const scope of [REMOTE_ITALY, { remote: false, italy: false }]) {
    const { fit, skills } = await okWith(world, actor, cvId, scope);
    expect(await world.core.as(actor).insights.market({ scope })).toMatchObject({
      value: { cv: { cvId }, fit, skills },
    });
  }
  const everyRole = await world.core.as(actor).insights.market({ roleId: 0, scope: REMOTE_ITALY });
  expect(everyRole).toMatchObject({ value: { fit: null, pool: { status: "ok" } } });
});

test("the guest's persona has a figure and real gaps", async () => {
  const world = newWorld();
  const { db, clock, core } = world;
  // The demo data that a preview gets (scripts/seed.ts).
  const history = buildFixtureHistory({ count: 2_400, seed: 2, now: new Date(clock.now()) });
  for (let from = 0; from < history.length; from += 400)
    await db.batch(catalogStatements(db, history.slice(from, from + 400)));
  await core.system().ingest.aggregate(today(world));
  const guest = await makeActor(world);
  await core.visitor().seedSandbox(guest.userId, "en");
  const list = await core.as(guest).cv.list();
  const [demo] = list.ok ? list.value.cvs : [];
  expect(demo?.name).toBe(PERSONA.cvNames.en);
  const { fit, gaps } = await okWith(world, guest, demo?.id ?? "");
  expect(fit.percent).toBeGreaterThan(20);
  expect(fit.percent).toBeLessThan(90);
  expect(gaps.length).toBeGreaterThan(2);
});

test("a sent CV keeps the order of demand of its day, and a later day makes no second copy", async () => {
  const world = newWorld();
  const actor = await makeActor(world);
  const { applications } = world.core.as(actor);
  await openings(world, { count: 30, title: "Front-end Developer", asking: ASKING });
  const cvId = await aimedAt(world, actor, "front-end-developer", [
    "typescript",
    "react",
    "python",
  ]);
  const send = async () => {
    const target = { id: await makeExternal(world, actor) };
    await applications.markSent({ target, cvId, sentOn: today(world) });
    const sent = await applications.sentCv(target);
    if (!sent.ok) throw new Error(sent.error.code);
    return Object.fromEntries(sent.value.cv.skills.map(({ label, rank }) => [label.en, rank]));
  };
  const first = await send();
  expect(first.Python).toBeNull();
  expect(first.React ?? 99).toBeLessThan(first.TypeScript ?? 0);

  world.clock.advance(DAY);
  await openings(world, { count: 30, title: "Front-end Developer", asking: { TypeScript: 30 } });
  expect(await send(), "the same CV, so the same copy").toEqual(first);
});
