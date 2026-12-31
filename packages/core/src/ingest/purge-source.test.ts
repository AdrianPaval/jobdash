import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import {
  extractAllSkills,
  listAllJobs,
  makeActor,
  makeExternal,
  makeOwner,
  makePosting,
  newSource,
  runSource,
  testCore,
  type TestCore,
} from "../testing/index";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const count = async (sql: string, ...values: unknown[]) =>
  (await env.DB.prepare(`SELECT count(*) AS n FROM ${sql}`)
    .bind(...values)
    .first<number>("n")) ?? 0;

/** What the owner does. A source of the tests is called by its key. */
async function ask(world: TestCore, key: string) {
  const asked = await world.core.as(await makeOwner(world)).admin.sources.purge({ key, name: key });
  expect(asked).toEqual({ ok: true, value: undefined });
}
/** What the Workflow does, one step after another. Gives how many steps it took. */
async function purgeAll(world: TestCore, sourceKey: string) {
  for (let steps = 1; ; steps++) {
    const { state } = await world.core.system().ingest.purgeSource({ sourceKey });
    if (state !== "more") return { state, steps };
  }
}
const startRun = (world: TestCore, key: string) =>
  world.core.system().ingest.startRun({
    instanceId: world.ids.new(),
    trigger: "manual",
    sources: [{ key, adapter: key }],
  });
async function saveJob(world: TestCore, title: string) {
  const { applications } = world.core.as(await makeActor(world));
  const job = (await listAllJobs(world)).find((one) => one.title === title);
  const saved = await applications.save({ jobId: job?.id ?? 0 });
  if (!saved.ok) throw new Error(saved.error.code);
  return async () => {
    const list = await applications.applyNext();
    if (!list.ok) throw new Error(list.error.code);
    return list.value;
  };
}
const rawFiles = async (key: string) =>
  (await env.FILES.list({ prefix: `raw/${key}/` })).objects.length;

test("a purge leaves no posting, description or raw file of the source, and nothing else goes", async () => {
  const world = testCore(env);
  const [gone, kept] = [newSource(), `${newSource()}`];
  const closing = makePosting({ title: "Closed long ago", companyName: "Only Here" });
  await runSource(world, gone, [closing, makePosting({ title: "Purged Purser" })]);
  await runSource(world, gone, [], { closed: [closing.sourceId] });
  await runSource(world, kept, [makePosting({ title: "Kept Keeper" })]);
  await env.FILES.put(`raw/${gone}/1/page-1.json.gz`, "x");
  await env.FILES.put(`raw/${gone}/2/page-1.json.gz`, "x");
  await env.FILES.put(`raw/${gone}0/1/page-1.json.gz`, "the key of another source begins the same");
  const of = "posting p WHERE p.source_key = ?";
  const described =
    "posting_description d JOIN posting p ON p.id = d.posting_id WHERE source_key = ?";
  expect([await count(of, gone), await count(described, gone)]).toEqual([2, 2]);

  await ask(world, gone);
  expect(await purgeAll(world, gone)).toMatchObject({ state: "done" });

  expect([await count(of, gone), await count(described, gone), await rawFiles(gone)]).toEqual([
    0, 0, 0,
  ]);
  expect(await rawFiles(`${gone}0`)).toBe(1);
  expect([await count(of, kept), await count(described, kept)]).toEqual([1, 1]);
  expect(await listAllJobs(world, { query: "Purser" })).toEqual([]);
  expect(await listAllJobs(world, { query: "Keeper" })).toHaveLength(1);
  expect(await count("job WHERE title IN ('Closed long ago', 'Purged Purser')")).toBe(0);
  expect(await count("job_fts WHERE title = 'Purged Purser'")).toBe(0);
  expect(await count("company WHERE name = 'Only Here'")).toBe(0);
});

test("a job that another source lists too survives, as that source describes it", async () => {
  const world = testCore(env);
  const [gone, kept] = [newSource(), newSource()];
  const same = { title: "Twice Listed", companyName: "Doubles" };
  await runSource(world, gone, [
    makePosting({ ...same, descriptionHtml: "<p>We use Kubernetes.</p>", salaryMin: 50_000 }),
  ]);
  const other = makePosting({ ...same, descriptionHtml: "<p>We use React.</p>" });
  await runSource(world, kept, [other]);
  await extractAllSkills(world);
  const [before] = await listAllJobs(world, { query: "Twice" });
  expect(before?.alsoOn).toHaveLength(1);
  expect(before?.skills.map(({ slug }) => slug)).toEqual(["kubernetes"]);
  const saved = await saveJob(world, "Twice Listed");

  await ask(world, gone);
  await purgeAll(world, gone);
  await extractAllSkills(world);

  const [after] = await listAllJobs(world, { query: "Twice" });
  expect(after).toMatchObject({ id: before?.id, applyUrl: other.applyUrl, alsoOn: [] });
  expect(after?.attribution.source).toBe(kept);
  expect(after?.skills.map(({ slug }) => slug)).toEqual(["react"]);
  expect((await saved()).waiting, "still one of ours").toMatchObject([{ external: null }]);
  expect(await listAllJobs(world, { query: "kubernetes twice" })).toEqual([]);
});

test("a saved job stays in its owner's list as an external one, in its place", async () => {
  const world = testCore(env);
  const source = newSource();
  const open = makePosting({ title: "Saved Open", companyName: "Fiordo" });
  const closed = makePosting({ title: "Saved Closed", companyName: "Fiordo" });
  await runSource(world, source, [open, closed]);
  const actor = await makeActor(world);
  const { applications } = world.core.as(actor);
  const jobs = await listAllJobs(world);
  const idOf = (title: string) => jobs.find((job) => job.title === title)?.id ?? 0;
  await applications.save({ jobId: idOf("Saved Open") });
  await applications.save({ jobId: idOf("Saved Closed") });
  await makeExternal(world, actor, { externalTitle: "By hand" });
  world.clock.advance(DAY);
  const closedAt = new Date(world.clock.now());
  await runSource(world, source, [open], { closed: [closed.sourceId] });
  world.clock.advance(3 * DAY);

  await ask(world, source);
  await purgeAll(world, source);

  const list = await applications.applyNext();
  if (!list.ok) throw new Error(list.error.code);
  expect(list.value.waiting).toMatchObject([
    { job: null, external: { title: "Saved Open", company: "Fiordo", url: open.applyUrl } },
    { job: null, external: { title: "By hand" } },
  ]);
  expect(list.value.gone, "it doesn't jump back into the list").toMatchObject([
    { job: null, external: { title: "Saved Closed", company: "Fiordo", url: closed.applyUrl } },
  ]);
  expect(list.value.gone[0]?.closedAt?.toISOString().slice(0, 10)).toBe(
    closedAt.toISOString().slice(0, 10),
  );
  expect(await applications.saved()).toMatchObject({ value: { count: 2, jobs: [] } });
});

test("a purge that stops halfway leaves everything usable, and goes on where it stopped", async () => {
  const world = testCore(env);
  const source = newSource();
  const titles = Array.from({ length: 230 }, (_, n) => `Halfway ${n}`);
  await runSource(
    world,
    source,
    titles.map((title) => makePosting({ title, companyName: "Halves" })),
  );
  const { ingest } = world.core.system();
  await ask(world, source);
  const isListed = async () => (await ingest.purgesToDo()).includes(source);

  expect(await ingest.purgeSource({ sourceKey: source })).toEqual({ state: "more", postings: 100 });
  const left = await count("posting WHERE source_key = ?", source);
  expect(left).toBe(130);
  expect(await count("job WHERE title LIKE 'Halfway %'"), "no job without a posting").toBe(left);
  expect(await listAllJobs(world, { query: "Halfway" })).not.toEqual([]);
  expect(await isListed()).toBe(true);

  world.clock.advance(DAY); // it died, and the next night comes
  expect(await purgeAll(world, source)).toMatchObject({ state: "done" });
  expect(await count("posting WHERE source_key = ?", source)).toBe(0);
  expect(await count("job WHERE title LIKE 'Halfway %'")).toBe(0);
  expect(await isListed()).toBe(false);
  expect(await ingest.purgeSource({ sourceKey: source }), "again").toEqual({
    state: "done",
    postings: 0,
  });
});

test("a purge waits for the run that is going, but not for one that died", async () => {
  const world = testCore(env);
  const source = newSource();
  await runSource(world, source, [makePosting()]);
  const run = await startRun(world, source);
  if (!run.ok) throw new Error(run.error.code);
  const { ingest } = world.core.system();
  await ask(world, source);
  // The run had begun, so it goes on storing.
  await ingest.savePostings({
    runId: run.value.runId,
    sourceKey: source,
    postings: [makePosting()],
  });
  expect(await ingest.purgeSource({ sourceKey: source })).toEqual({
    state: "waiting",
    postings: 0,
  });
  expect(await count("posting WHERE source_key = ?", source)).toBe(2);

  await ingest.finishRun(run.value.runId);
  expect(await purgeAll(world, source)).toMatchObject({ state: "done" });
  expect(await count("posting WHERE source_key = ?", source)).toBe(0);

  const [dead, late] = [newSource(), newSource()];
  await runSource(world, late, [makePosting()]);
  expect(await startRun(world, dead)).toMatchObject({ ok: true });
  await ask(world, late);
  expect(await purgeAll(world, late)).toMatchObject({ state: "waiting" });
  world.clock.advance(7 * HOUR);
  expect(await purgeAll(world, late)).toMatchObject({ state: "done" });
});

test("no run starts beside a purge, unless the purge has died", async () => {
  const world = testCore(env);
  world.clock.advance(30 * DAY); // past whatever the tests before this one left open
  const [source, other] = [newSource(), newSource()];
  await runSource(
    world,
    source,
    Array.from({ length: 101 }, () => makePosting()),
  );
  await ask(world, source);
  const { ingest } = world.core.system();
  expect(await ingest.purgeSource({ sourceKey: source })).toMatchObject({ state: "more" });
  const purging = { ok: false, error: { code: "purging" } };
  expect(await startRun(world, other)).toEqual(purging);

  world.clock.advance(11 * 60_000);
  const run = await startRun(world, other);
  if (!run.ok) throw new Error(run.error.code);
  expect(await purgeAll(world, source), "now the purge waits").toMatchObject({ state: "waiting" });
  await ingest.finishRun(run.value.runId);
  expect(await purgeAll(world, source)).toMatchObject({ state: "done" });
  expect(await startRun(world, other), "at once after a purge that is done").toMatchObject({
    ok: true,
  });
});

test("a source that was purged starts anew once it is switched on", async () => {
  const world = testCore(env);
  world.clock.advance(60 * DAY);
  const source = newSource();
  await runSource(world, source, [makePosting()]);
  await env.DB.prepare("UPDATE source SET high_water_mark = 'x' WHERE key = ?").bind(source).run();
  await ask(world, source);
  await purgeAll(world, source);
  const row = await env.DB.prepare(
    "SELECT enabled, high_water_mark, last_ok_run_at, purge_requested_at, purge_worked_at FROM source WHERE key = ?",
  )
    .bind(source)
    .first();
  expect(row).toEqual({
    enabled: 0,
    high_water_mark: null,
    last_ok_run_at: null,
    purge_requested_at: null,
    purge_worked_at: null,
  });

  const { admin } = world.core.as(await makeOwner(world));
  expect(await admin.sources.setEnabled({ key: source, isOn: true })).toMatchObject({ ok: true });
  await runSource(world, source, [makePosting({ title: "Read Anew" })]);
  const [again] = await listAllJobs(world, { query: "Anew" });
  expect(again, "what it had already isn't new").toMatchObject({ isNew: false });
});
