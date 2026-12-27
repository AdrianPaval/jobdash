import { env } from "cloudflare:workers";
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
const ONE = { closeAfterMissedRuns: 1 };

let companies = 0;
const newCompany = () => `Linkers q${companies++}q`; // no name starts another one
const jobsOf = (world: TestCore, companyName: string) => listAllJobs(world, { query: companyName });

/** The same opening at two sources, each with its own posting, stored by two runs. */
async function onTwoSources(
  first: Partial<NormalizedPosting> = {},
  second: Partial<NormalizedPosting> = {},
) {
  const world = testCore(env);
  const companyName = newCompany();
  const [a, b] = [newSource(), newSource()];
  const one = makePosting({ companyName, ...first });
  const other = makePosting({ companyName, ...second });
  await runSource(world, a, [one]);
  world.clock.advance(DAY);
  await runSource(world, b, [other]);
  return { world, companyName, a, b, one, other, jobs: () => jobsOf(world, companyName) };
}

test("one opening on two sources is one job that names both", async () => {
  const { jobs, a, b, one, other } = await onTwoSources({}, { title: "SOFTWARE  engineer" });
  expect(await jobs()).toMatchObject([
    {
      title: "Software Engineer",
      attribution: { source: a, url: one.url },
      alsoOn: [{ source: b, url: other.url }],
    },
  ]);
});

test.each<[string, Partial<NormalizedPosting>, Partial<NormalizedPosting>]>([
  ["another title", {}, { title: "Senior Software Engineer" }],
  ["another place", {}, { eligibleCountries: ["US"] }],
  ["a place nobody knows", { eligibleCountries: null }, { eligibleCountries: null }],
])("two jobs stay two: %s", async (_name, first, second) => {
  const { jobs } = await onTwoSources(first, second);
  const found = await jobs();
  expect(found).toHaveLength(2);
  expect(found.flatMap(({ alsoOn }) => alsoOn)).toEqual([]);
});

test("one source's own postings are never merged, and a third that fits both stays apart", async () => {
  const world = testCore(env);
  const companyName = newCompany();
  const twins = [makePosting({ companyName }), makePosting({ companyName })];
  await runSource(world, newSource(), twins);
  expect(await jobsOf(world, companyName)).toHaveLength(2);
  await runSource(world, newSource(), [makePosting({ companyName })]);
  expect(await jobsOf(world, companyName)).toHaveLength(3);
});

test("two postings of the second source can't both join the job of the first", async () => {
  const world = testCore(env);
  const companyName = newCompany();
  await runSource(world, newSource(), [makePosting({ companyName })]);
  await runSource(world, newSource(), [makePosting({ companyName }), makePosting({ companyName })]);
  const found = await jobsOf(world, companyName);
  expect(found.map(({ alsoOn }) => alsoOn.length).sort()).toEqual([0, 1]);
});

test("a job first seen more than 30 days ago is another opening", async () => {
  for (const [days, jobs] of [
    [30, 1],
    [31, 2],
  ] as const) {
    const world = testCore(env);
    const companyName = newCompany();
    await runSource(world, newSource(), [makePosting({ companyName })]);
    world.clock.advance(days * DAY - 5_000); // a run takes 5 seconds
    await runSource(world, newSource(), [makePosting({ companyName })]);
    expect(await jobsOf(world, companyName), `${days} days`).toHaveLength(jobs);
  }
});

test("sources that save at the same moment still make one job", async () => {
  const world = testCore(env);
  const { ingest } = world.core.system();
  const companyName = newCompany();
  const keys = [newSource(), newSource(), newSource()];
  const run = await ingest.startRun({
    instanceId: "side-by-side",
    trigger: "manual",
    sources: keys.map((key) => ({ key, adapter: key })),
  });
  if (!run.ok) throw new Error(run.error.code);
  const { runId } = run.value;
  await Promise.all(
    keys.map((sourceKey) =>
      ingest.savePostings({ runId, sourceKey, postings: [makePosting({ companyName })] }),
    ),
  );
  await ingest.finishRun(runId);
  const found = await jobsOf(world, companyName);
  expect(found.map(({ alsoOn }) => alsoOn.length)).toEqual([2]);
});

test("a job with two postings stays open until both close, and reopens with either", async () => {
  const { world, a, b, one, other, jobs } = await onTwoSources();
  const [job] = await jobs();
  world.clock.advance(DAY);
  await runSource(world, a, [], ONE);
  expect(await jobs(), "shown from the one that is left").toMatchObject([
    {
      id: job?.id,
      attribution: { source: b, url: other.url },
      applyUrl: other.applyUrl,
      alsoOn: [],
    },
  ]);
  await runSource(world, b, [], ONE);
  expect(await jobs()).toEqual([]);
  await runSource(world, a, [one], ONE);
  expect(await jobs()).toMatchObject([{ id: job?.id, attribution: { source: a }, alsoOn: [] }]);
});

test("a closed job reopens when another source has it", async () => {
  const world = testCore(env);
  const companyName = newCompany();
  const [a, b] = [newSource(), newSource()];
  await runSource(world, a, [makePosting({ companyName })]);
  await runSource(world, a, [], ONE);
  expect(await jobsOf(world, companyName)).toEqual([]);
  await runSource(world, b, [makePosting({ companyName })]);
  expect(await jobsOf(world, companyName)).toMatchObject([
    { attribution: { source: b }, alsoOn: [] },
  ]);
});

const detailOf = async (world: TestCore, id = 0) => {
  const detail = await world.core.as(await makeActor(world)).jobs.detail({ id });
  if (!detail.ok) throw new Error(detail.error.code);
  return detail.value;
};
const salary = { salaryMin: 50_000, salaryCurrency: "EUR", salaryPeriod: "year" } as const;
const snippet = { hasFullDescription: false, descriptionHtml: "<p>A few words…</p>" };

test.each<[string, Partial<NormalizedPosting>, Partial<NormalizedPosting>, "first" | "second"]>([
  ["a full description beats a snippet", snippet, {}, "second"],
  ["a salary wins", {}, salary, "second"],
  ["but not over a full description", {}, { ...snippet, ...salary }, "first"],
  ["else the one we knew first", {}, {}, "first"],
])("a job is shown from its richest posting: %s", async (_name, first, second, winner) => {
  const { world, a, b, jobs } = await onTwoSources(
    { descriptionHtml: "<p>first</p>", ...first },
    { descriptionHtml: "<p>second</p>", ...second },
  );
  const [job] = await jobs();
  expect(job?.attribution.source).toBe(winner === "first" ? a : b);
  expect((await detailOf(world, job?.id)).descriptionHtml).toBe(`<p>${winner}</p>`);
});

test("a posting that becomes another opening leaves its job, which stays as it was", async () => {
  const { world, a, b, one, other, jobs } = await onTwoSources();
  const [before] = await jobs();
  world.clock.advance(DAY);
  await runSource(world, a, [{ ...one, title: "Head of Boats" }]);
  const after = await jobs();
  expect(after).toHaveLength(2);
  expect(after.find(({ id }) => id === before?.id)).toMatchObject({
    title: "Software Engineer",
    attribution: { source: b, url: other.url },
    alsoOn: [],
  });
  expect(await listAllJobs(world, { query: "head boats" })).toMatchObject([
    { attribution: { source: a }, alsoOn: [] },
  ]);
  expect(await runSource(world, a, [{ ...one, title: "Head of Boats" }])).toMatchObject({
    saved: { new: 0, updated: 0 },
  });
});

test("a job is matched by what it is now, not by what it was", async () => {
  const world = testCore(env);
  const companyName = newCompany();
  const a = newSource();
  const posting = makePosting({ companyName, title: "Diver" });
  await runSource(world, a, [posting]);
  await runSource(world, a, [{ ...posting, title: "Pilot" }]);
  const b = newSource();
  await runSource(world, b, [
    makePosting({ companyName, title: "Pilot" }),
    makePosting({ companyName, title: "Diver" }),
  ]);
  const found = await jobsOf(world, companyName);
  expect(found.map(({ title, alsoOn }) => [title, alsoOn.length]).sort()).toEqual([
    ["Diver", 0],
    ["Pilot", 1],
  ]);
});

test("a job isn't new because a source we have just added lists it too", async () => {
  const world = testCore(env);
  const companyName = newCompany();
  const [known, added] = [newSource(), newSource()];
  await runSource(world, known, []);
  await runSource(world, known, [makePosting({ companyName, title: "Fresh" })]);
  // The first run of a source brings its backlog, here with a posting that is richer.
  await runSource(world, added, [
    makePosting({ companyName, title: "Fresh", ...salary }),
    makePosting({ companyName, title: "Old" }),
  ]);
  const found = await jobsOf(world, companyName);
  expect(Object.fromEntries(found.map(({ title, isNew }) => [title, isNew]))).toEqual({
    Fresh: true,
    Old: false,
  });
});

test("the date of a job is the earliest that any source gives", async () => {
  const { jobs } = await onTwoSources(
    { postedAt: new Date("2026-06-12") },
    { postedAt: new Date("2026-06-10"), ...salary },
  );
  expect(await jobs()).toMatchObject([{ postedAt: new Date("2026-06-10") }]);
});

test("250 postings that another source has already are all linked", async () => {
  const world = testCore(env);
  const companyName = newCompany();
  const listed = () =>
    Array.from({ length: 250 }, (_, n) => makePosting({ companyName, title: `Row ${n}` }));
  await runSource(world, newSource(), listed());
  expect((await runSource(world, newSource(), listed())).saved.new).toBe(250);
  const found = await jobsOf(world, companyName);
  expect(found).toHaveLength(250);
  expect(found.every(({ alsoOn }) => alsoOn.length === 1)).toBe(true);
});

test("one posting twice in a run, with small differences, is one update a day at most", async () => {
  const world = testCore(env);
  const { ingest } = world.core.system();
  const sourceKey = newSource();
  const posting = makePosting({ companyName: newCompany() });
  const other = { ...posting, category: "devops" as const };
  await runSource(world, sourceKey, [posting]);
  const run = await ingest.startRun({
    instanceId: "same-twice",
    trigger: "manual",
    sources: [{ key: sourceKey, adapter: sourceKey }],
  });
  if (!run.ok) throw new Error(run.error.code);
  const { runId } = run.value;
  const save = (postings: NormalizedPosting[]) =>
    ingest.savePostings({ runId, sourceKey, postings });
  expect(await save([posting])).toEqual({ new: 0, updated: 0 });
  expect(await save([other]), "from another page of the same run").toEqual({ new: 0, updated: 0 });
  await ingest.finishRun(runId);
});
