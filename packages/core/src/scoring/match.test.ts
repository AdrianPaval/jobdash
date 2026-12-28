import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import type { Actor } from "../access/index";
import type { JobSearch } from "../jobs/index";
import {
  buildFixtureCatalog,
  catalogStatements,
  EVERY_JOB,
  extractAllSkills,
  makeActor,
  makeCv,
  makePosting,
  newSource,
  roleId,
  runSource,
  skillIds,
  testCore,
  type TestCore,
} from "../testing/index";
import { parseTaxonomy } from "../skills/taxonomy";
import { SEED } from "@jobdash/db/seed";

/** A search as the page starts it: without an order of its own. */
const BEST: JobSearch = { ...EVERY_JOB, sort: null, direction: null };

/** A world with one job per text, read by the dictionary step. The first is the oldest. */
async function worldOf(company: string, descriptions: string[]) {
  const world = testCore(env);
  await runSource(
    world,
    newSource(),
    descriptions.map((text, index) =>
      makePosting({
        companyName: company,
        title: `Job ${index + 1}`,
        descriptionHtml: `<p>${text}</p>`,
        postedAt: new Date(Date.UTC(2026, 5, 1 + index)),
      }),
    ),
  );
  await extractAllSkills(world);
  return world;
}

async function search(world: TestCore, actor: Actor, values: Partial<JobSearch>) {
  const list = await world.core.as(actor).jobs.search({ ...BEST, ...values });
  if (!list.ok) throw new Error(list.error.code);
  return list.value;
}
const percents = ({ jobs }: Awaited<ReturnType<typeof search>>) =>
  jobs.map(({ title, match }) => [title, match?.percent]);

/** ADR 0020's worked example: 1 each, English 0.5 and teamwork 0.25, so 4.75 in all. */
const EXAMPLE = "TypeScript, React, PostgreSQL, Agile, English and teamwork";
test.each([
  { skills: ["typescript", "react", "postgresql", "agile", "english", "teamwork"], percent: 100 },
  { skills: ["typescript", "react", "postgresql", "agile", "english"], percent: 95 },
  { skills: ["typescript", "react", "english"], percent: 53 },
  { skills: ["teamwork"], percent: 5 },
  { skills: ["python"], percent: 0 },
])("ADR 0020's example is a match of $percent% for $skills", async ({ skills, percent }) => {
  const world = await worldOf("Worked Example", [EXAMPLE]);
  const actor = await makeActor(world);
  await makeCv(world, actor, { skills });
  const { jobs } = await search(world, actor, { query: "worked example" });
  const have = skills.filter((slug) => slug !== "python").length;
  expect(jobs[0]?.match).toEqual({ percent, have, of: 6 });
  const onCv = jobs[0]?.skills.filter(({ isOnCv }) => isOnCv).map(({ slug }) => slug);
  expect(onCv?.sort()).toEqual(skills.filter((slug) => slug !== "python").sort());
  const detail = await world.core.as(actor).jobs.detail({ id: jobs[0]?.id ?? 0 });
  expect(detail).toMatchObject({ ok: true, value: { match: { percent, have, of: 6 } } });
});

test("a job with too few skills, or not read yet, has no match and comes last in both directions", async () => {
  const world = await worldOf("Too Little", [
    "Docker, Kubernetes and Linux",
    "Docker and Kubernetes",
    "Bees",
    "Python, Java and Docker",
  ]);
  await runSource(world, newSource(), [
    makePosting({ companyName: "Too Little", title: "Unread", descriptionHtml: "<p>Docker</p>" }),
  ]);
  const actor = await makeActor(world);
  await makeCv(world, actor, { skills: ["docker", "kubernetes", "linux"] });
  const noMatch = [
    ["Unread", null],
    ["Job 3", null],
    ["Job 2", null],
  ];
  const query = "too little";
  expect(percents(await search(world, actor, { query }))).toEqual([
    ["Job 1", 100],
    ["Job 4", 33],
    ...noMatch,
  ]);
  const worst = await search(world, actor, { query, sort: "match", direction: "asc" });
  expect(percents(worst)).toEqual([["Job 4", 33], ["Job 1", 100], ...noMatch]);
});

test("the best match comes first unless another order is asked for, and the newest breaks a tie", async () => {
  const world = await worldOf("Tie House", [
    "Docker, Python and Java",
    "Docker, Kafka and Java",
    "Python, Java and Kafka",
  ]);
  const actor = await makeActor(world);
  await makeCv(world, actor, { name: "Mine", skills: ["docker"] });
  const query = "tie house";
  const best = await search(world, actor, { query });
  expect(best).toMatchObject({
    sort: "match",
    direction: "desc",
    cv: { name: "Mine", skillCount: 1 },
  });
  expect(best.jobs.map(({ title }) => title)).toEqual(["Job 2", "Job 1", "Job 3"]);
  const newest = await search(world, actor, { query, sort: "posted", direction: "desc" });
  expect(percents(newest)).toEqual([
    ["Job 3", 0],
    ["Job 2", 33],
    ["Job 1", 33],
  ]);
});

test("without a CV, or with an empty one, jobs come newest first and nothing is matched", async () => {
  const world = await worldOf("No Resume", ["Docker, Python and Java", "Bees"]);
  const actor = await makeActor(world);
  const query = "no resume";
  for (const cv of [null, { name: "Empty", skillCount: 0 }]) {
    if (cv) await makeCv(world, actor, { name: cv.name });
    for (const sort of [null, "match"] as const) {
      const list = await search(world, actor, { query, sort });
      expect(list).toMatchObject({ sort: "posted", direction: "desc", cv: cv && { ...cv } });
      expect(list.jobs.map(({ title }) => title)).toEqual(["Job 2", "Job 1"]);
      expect(list.jobs.map(({ match }) => match)).toEqual([null, null]);
      expect(list.jobs[1]?.skills[0]).toMatchObject({ isOnCv: false });
    }
  }
});

test("a changed skill or another active CV counts at once, and the years never do", async () => {
  const world = await worldOf("At Once", ["Docker, Python and Java"]);
  const actor = await makeActor(world);
  const id = await makeCv(world, actor, { skills: ["docker"] });
  const other = await makeCv(world, actor, { skills: ["docker", "python", "java"] });
  const cvs = world.core.as(actor).cv;
  const percent = async () =>
    (await search(world, actor, { query: "at once" })).jobs[0]?.match?.percent;
  expect(await percent()).toBe(33);
  const [docker = 0, python = 0] = await skillIds(world, "docker", "python");
  await cvs.update({ id, setSkills: [{ skillId: python, years: null, level: null }] });
  expect(await percent()).toBe(67);
  await cvs.update({ id, setSkills: [{ skillId: python, years: 0, level: null }] });
  expect(await percent()).toBe(67);
  await cvs.update({ id, removeSkills: [docker, python] });
  expect((await search(world, actor, { query: "at once" })).jobs[0]?.match).toBeNull();
  await cvs.setActive({ id: other });
  expect(await percent()).toBe(100);
  await cvs.update({ id: other, targetRoleId: await roleId(world, "data-engineer") });
  expect(await percent(), "the role isn't part of it").toBe(100);
});

test("only the user's own CV counts", async () => {
  const world = await worldOf("Own Only", ["Docker, Python and Java"]);
  const [mine, theirs] = [await makeActor(world), await makeActor(world)];
  await makeCv(world, theirs, { skills: ["docker", "python", "java"] });
  expect(await search(world, mine, { query: "own only" })).toMatchObject({ cv: null });
  await makeCv(world, mine, { skills: ["docker"] });
  expect(percents(await search(world, mine, { query: "own only" }))).toEqual([["Job 1", 33]]);
});

test("a CV with 120 skills works, and pages in order of match hold every job once", async () => {
  const world = testCore(env);
  await world.db.batch(
    catalogStatements(
      world.db,
      buildFixtureCatalog({ count: 120, seed: 1, now: new Date("2026-06-15T10:00:00Z") }),
    ),
  );
  const actor = await makeActor(world);
  const skills = parseTaxonomy(SEED)
    .skills.slice(0, 120)
    .map(({ slug }) => slug);
  await makeCv(world, actor, { skills });
  const first = await search(world, actor, {});
  expect(first.cv?.skillCount).toBe(120);
  const jobs = [...first.jobs];
  for (let page = 2; page <= first.pages; page++)
    jobs.push(...(await search(world, actor, { page })).jobs);
  expect(new Set(jobs.map(({ id }) => id)).size).toBe(first.total);
  const shown = jobs.map(({ match }) => match?.percent ?? -1);
  expect(shown).toEqual(shown.toSorted((a, b) => b - a));
  expect(new Set(shown).size, "there are different matches to sort").toBeGreaterThan(5);
});
