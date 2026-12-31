import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import {
  extractAllSkills,
  listAllJobs,
  makeActor,
  makePosting,
  newSource,
  runSource,
  testCore,
  type TestCore,
} from "../testing/index";

const DAY = 24 * 60 * 60 * 1000;

const count = async (sql: string, ...values: unknown[]) =>
  (await env.DB.prepare(`SELECT count(*) AS n FROM ${sql}`)
    .bind(...values)
    .first<number>("n")) ?? 0;
/** How many of a source's postings still have their text. */
const described = (source: string) =>
  count(
    "posting_description d JOIN posting p ON p.id = d.posting_id WHERE p.source_key = ?",
    source,
  );
const stored = (source: string) => count("posting WHERE source_key = ?", source);

/** What the Workflow does, one step after another. */
async function pruneAll({ core }: TestCore) {
  const { ingest } = core.system();
  let steps = 1;
  while (!(await ingest.prune()).isDone) steps++;
  return steps;
}
async function saveJob(world: TestCore, title: string) {
  const { applications, jobs } = world.core.as(await makeActor(world));
  const id = (await listAllJobs(world)).find((job) => job.title === title)?.id ?? 0;
  expect(await applications.save({ jobId: id })).toMatchObject({ ok: true });
  return { id, applications, jobs };
}

test("a job loses its text 90 days after it closed, and keeps everything else", async () => {
  const world = testCore(env);
  const source = newSource();
  const closing = makePosting({ title: "Pruned Pruner", descriptionHtml: "<p>We use React.</p>" });
  await runSource(world, source, [closing]);
  await extractAllSkills(world);
  const { id, applications, jobs } = await saveJob(world, "Pruned Pruner");
  await runSource(world, source, [], { closed: [closing.sourceId] });

  world.clock.advance(89 * DAY);
  await pruneAll(world);
  expect(await described(source)).toBe(1);

  world.clock.advance(DAY);
  await pruneAll(world);
  expect([await stored(source), await described(source)]).toEqual([1, 0]);
  const list = await applications.applyNext();
  expect(list, "whoever saved it keeps it").toMatchObject({ value: { gone: [{ job: { id } }] } });
  expect(await jobs.detail({ id })).toMatchObject({
    ok: true,
    value: { title: "Pruned Pruner", descriptionHtml: null, skills: [{ slug: "react" }] },
  });
});

test("an open job keeps its texts, however old, and that of a source it has left", async () => {
  const world = testCore(env);
  const [left, stays] = [newSource(), newSource()];
  const same = { title: "Still Open", companyName: "Evergreen" };
  const gone = makePosting(same);
  const open = makePosting(same);
  await runSource(world, left, [gone]);
  await runSource(world, stays, [open]);
  expect(await count("job WHERE title = 'Still Open'"), "one job").toBe(1);
  await runSource(world, left, [], { closed: [gone.sourceId] });
  for (let month = 0; month < 5; month++) {
    world.clock.advance(30 * DAY);
    await runSource(world, stays, [open]);
  }
  await pruneAll(world);
  expect([await described(left), await described(stays)]).toEqual([1, 1]);

  await runSource(world, stays, [], { closed: [open.sourceId] });
  await pruneAll(world);
  expect([await described(left), await described(stays)], "the job closed today").toEqual([1, 1]);
  world.clock.advance(90 * DAY);
  await pruneAll(world);
  expect([await described(left), await described(stays)]).toEqual([0, 0]);
});

test("a pruned job that is listed again gets its text back", async () => {
  const world = testCore(env);
  const source = newSource();
  const back = makePosting({ title: "Back Again", descriptionHtml: "<p>We build boats.</p>" });
  const expired = makePosting({ expiresAt: new Date(world.clock.now() + DAY) });
  await runSource(world, source, [back, expired]);
  await runSource(world, source, [], { closed: [back.sourceId, expired.sourceId] });
  world.clock.advance(90 * DAY);
  await pruneAll(world);
  expect(await described(source)).toBe(0);

  // A feed can go on sending an expired one, which stays closed and so without its text.
  expect((await runSource(world, source, [back, expired])).saved).toEqual({ new: 0, updated: 1 });
  expect(await described(source)).toBe(1);
  const [job] = await listAllJobs(world, { query: "Back Again" });
  const { jobs } = world.core.as(await makeActor(world));
  expect(await jobs.detail({ id: job?.id ?? 0 })).toMatchObject({
    value: { descriptionHtml: "<p>We build boats.</p>" },
  });
  await pruneAll(world);
  expect(await described(source), "it is open").toBe(1);
  expect((await runSource(world, source, [back, expired])).saved).toEqual({ new: 0, updated: 0 });
});

test("a run's record goes after a year, with its sources' parts", async () => {
  const world = testCore(env);
  const source = newSource();
  const posting = makePosting({ title: "Outlives Its Run" });
  const { runId: old } = await runSource(world, source, [posting]);
  world.clock.advance(DAY);
  const { runId: next } = await runSource(world, source, [posting]);
  const records = async (id: number) => [
    await count("ingest_run WHERE id = ?", id),
    await count("source_run WHERE ingest_run_id = ?", id),
  ];

  world.clock.advance(364 * DAY - 60_000);
  await pruneAll(world);
  expect([await records(old), await records(next)]).toEqual([
    [1, 1],
    [1, 1],
  ]);
  world.clock.advance(120_000);
  await pruneAll(world);
  expect([await records(old), await records(next)]).toEqual([
    [0, 0],
    [1, 1],
  ]);
  expect(await stored(source)).toBe(1);
});

test("Himalayas' closed jobs go 100 days after we first saw them, and a saved one becomes external", async () => {
  const world = testCore(env);
  const [himalayas, other] = ["himalayas", newSource()];
  const make = (title: string) => makePosting({ title, companyName: "Yeti Works" });
  const [saved, unsaved, open] = [make("Yeti Saved"), make("Yeti Unsaved"), make("Yeti Open")];
  const [shared, sharedToo] = [make("Yeti Shared"), make("Yeti Shared")];
  const elsewhere = make("Yeti Elsewhere");
  await runSource(world, himalayas, [saved, unsaved, open, shared]);
  await runSource(world, other, [sharedToo, elsewhere]);
  const { applications } = await saveJob(world, "Yeti Saved");
  await runSource(world, himalayas, [open], {
    closed: [saved, unsaved, shared].map(({ sourceId }) => sourceId),
  });
  await runSource(world, other, [sharedToo], { closed: [elsewhere.sourceId] });

  world.clock.advance(50 * DAY);
  await runSource(world, himalayas, [open]);
  await runSource(world, other, [sharedToo]);
  world.clock.advance(49 * DAY);
  await pruneAll(world);
  expect(await stored(himalayas)).toBe(4);

  world.clock.advance(2 * DAY);
  await pruneAll(world);
  const { results } = await env.DB.prepare(
    "SELECT title FROM posting WHERE source_key = 'himalayas' ORDER BY title",
  ).all();
  expect(results, "both of their jobs are open").toEqual([
    { title: "Yeti Open" },
    { title: "Yeti Shared" },
  ]);
  expect(await count("job WHERE title IN ('Yeti Saved', 'Yeti Unsaved')")).toBe(0);
  expect(await stored(other), "no other source has such a limit").toBe(2);
  expect(await applications.applyNext()).toMatchObject({
    value: { gone: [{ job: null, external: { title: "Yeti Saved", company: "Yeti Works" } }] },
  });
});

test("much to prune takes several steps, and each may be the last", async () => {
  const world = testCore(env);
  const source = newSource();
  const expiresAt = new Date(world.clock.now() + DAY);
  const postings = Array.from({ length: 501 }, () => makePosting({ expiresAt }));
  await runSource(world, source, postings);
  world.clock.advance(DAY);
  await runSource(world, source, []);
  world.clock.advance(90 * DAY);
  const { ingest } = world.core.system();
  expect(await ingest.prune()).toMatchObject({ descriptions: 500, isDone: false });
  expect(await described(source)).toBeLessThan(501);
  await pruneAll(world);
  expect([await stored(source), await described(source)]).toEqual([501, 0]);
  expect(await ingest.prune()).toMatchObject({ descriptions: 0, postings: 0, isDone: true });
});
