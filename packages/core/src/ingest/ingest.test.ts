import { env } from "cloudflare:workers";
import { job, posting, postingDescription } from "@jobdash/db/schema/jobs";
import { desc, eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { makeActor, makePosting, testCore, type TestCore } from "../testing/index";
import type { NormalizedPosting } from "./normalized-posting";

const HOUR = 60 * 60 * 1000;
let sources = 0;

/** A source of the test's own, so that no other test's runs count. */
const newSource = () => `source-${++sources}`;

/** One whole run of one source, the way the Workflow does it. */
async function runSource(
  { core, ids, clock }: TestCore,
  sourceKey: string,
  postings: NormalizedPosting[],
  outcome: { invalid?: number; skipped?: number; problem?: string } = {},
) {
  const { ingest } = core.system();
  const started = await ingest.startRun({
    instanceId: ids.new(),
    trigger: "manual",
    sources: [{ key: sourceKey, adapter: sourceKey }],
  });
  if (!started.ok) throw new Error(started.error.code);
  const { runId } = started.value;
  const saved = await ingest.savePostings({ runId, sourceKey, postings });
  const { invalid = 0, skipped = 0, problem = null } = outcome;
  const fetched = postings.length + invalid + skipped;
  clock.advance(5_000);
  const source = await ingest.finishSource({
    runId,
    sourceKey,
    counts: { ...saved, invalid, fetched },
    problem,
  });
  return { runId, saved, source, run: await ingest.finishRun(runId) };
}

/** The jobs a user sees, only those of this company. */
async function jobsOf(world: TestCore, companyName: string) {
  const list = await world.core.as(await makeActor(world)).jobs.list();
  if (!list.ok) throw new Error(list.error.code);
  return list.value.jobs.filter(({ company }) => company === companyName);
}

test("a run stores postings as jobs, and a second run adds none", async () => {
  const world = testCore(env);
  const source = newSource();
  const postings = [
    makePosting({ companyName: "Rerun Works", title: "Data Engineer" }),
    makePosting({ companyName: "Rerun Works", title: "QA Engineer" }),
  ];
  const first = await runSource(world, source, postings);
  expect(first).toMatchObject({ saved: { new: 2, updated: 0 }, source: "ok", run: "ok" });

  world.clock.advance(24 * HOUR);
  const second = await runSource(world, source, postings);
  expect(second).toMatchObject({ saved: { new: 0, updated: 0 }, run: "ok" });
  expect((await jobsOf(world, "Rerun Works")).map(({ title }) => title).sort()).toEqual([
    "Data Engineer",
    "QA Engineer",
  ]);
});

test("one save of 250 postings stores every one, once", async () => {
  const world = testCore(env);
  const postings = Array.from({ length: 250 }, (_, n) =>
    makePosting({ companyName: "Many Rows", title: `Engineer ${n}` }),
  );
  const source = newSource();
  expect((await runSource(world, source, postings)).saved).toEqual({ new: 250, updated: 0 });
  expect((await runSource(world, source, postings)).saved).toEqual({ new: 0, updated: 0 });
  expect(await jobsOf(world, "Many Rows")).toHaveLength(250);
});

test("a posting that the source sends twice in one page is stored once", async () => {
  const world = testCore(env);
  const posting = makePosting({ companyName: "Echo Labs" });
  expect((await runSource(world, newSource(), [posting, posting])).saved.new).toBe(1);
  expect(await jobsOf(world, "Echo Labs")).toHaveLength(1);
});

test("a changed posting updates its job", async () => {
  const world = testCore(env);
  const source = newSource();
  const posting = makePosting({ companyName: "Changing Minds", title: "Designer" });
  await runSource(world, source, [posting]);
  const changed = { ...posting, title: "Senior Designer", locationText: "Italy" };
  expect((await runSource(world, source, [changed])).saved).toEqual({ new: 0, updated: 1 });
  expect(await jobsOf(world, "Changing Minds")).toMatchObject([
    { title: "Senior Designer", location: "Italy" },
  ]);
});

test("a company is matched whatever its case, accents or legal form", async () => {
  const world = testCore(env);
  await runSource(world, newSource(), [
    makePosting({ companyName: "Città Aperta S.r.l." }),
    makePosting({ companyName: "CITTA APERTA" }),
  ]);
  expect(await jobsOf(world, "Città Aperta S.r.l.")).toHaveLength(2);
});

/** What was stored about one posting. No screen shows these yet (1.3, 2.2). */
async function stored({ db }: TestCore, sourceKey: string) {
  const [row] = await db
    .select()
    .from(posting)
    .innerJoin(job, eq(job.id, posting.jobId))
    .innerJoin(postingDescription, eq(postingDescription.postingId, posting.id))
    .where(eq(posting.sourceKey, sourceKey))
    .orderBy(desc(posting.id));
  if (!row) throw new Error("Nothing was stored");
  return row;
}

test("a script in a description or a title is harmless", async () => {
  const world = testCore(env);
  const source = newSource();
  const title = "Engineer <img src=x onerror=alert(1)>";
  await runSource(world, source, [
    makePosting({
      companyName: "Script Kitchen",
      title,
      descriptionHtml: `<h1>About</h1><p onclick="alert(1)">Build <b>boats</b> &lt;fast&gt;</p>
        <script>alert(1)</script><style>p{}</style><iframe src="https://evil.example"></iframe>
        <a href="javascript:alert(1)">one</a> <a href="https://ok.example" onmouseover="x()">two</a>
        <img src="x" onerror="alert(1)"><svg><script>alert(1)</script></svg>
        <ul><li>Rope &amp; sail</li></ul>`,
    }),
  ]);
  const { posting_description: description } = await stored(world, source);
  const rel = 'rel="nofollow noopener noreferrer" target="_blank"';
  expect(description.htmlSanitized.replace(/\s+/g, " ")).toBe(
    `<h3>About</h3><p>Build <b>boats</b> &lt;fast&gt;</p> <a ${rel}>one</a> ` +
      `<a href="https://ok.example" ${rel}>two</a> <ul><li>Rope &amp; sail</li></ul>`,
  );
  expect(description.textPlain).toBe("About\nBuild boats <fast>\none two\nRope & sail");
  // Plain text, whatever it looks like: the page escapes it.
  expect(await jobsOf(world, "Script Kitchen")).toMatchObject([{ title }]);
});

test("postings are backlog until their source has finished one good run", async () => {
  const world = testCore(env);
  const source = newSource();
  await runSource(world, source, [makePosting()], { problem: "http_500" });
  expect((await stored(world, source)).posting.isBacklog).toBe(true);
  await runSource(world, source, [makePosting()]);
  expect((await stored(world, source)).posting.isBacklog).toBe(true);
  await runSource(world, source, [makePosting()]);
  expect((await stored(world, source)).posting.isBacklog).toBe(false);
});

test("the requisition is the company and the title, however they are written", async () => {
  const world = testCore(env);
  const source = newSource();
  await runSource(world, source, [
    makePosting({ companyName: "Fiordo S.p.A.", title: "Senior Front-End Engineer (C#)" }),
  ]);
  expect((await stored(world, source)).job.requisitionKey).toBe(
    "fiordo|senior front end engineer c#",
  );
});

test.each([
  ["remote, worldwide", { eligibleCountries: [] }, true],
  ["remote, Italy among others", { eligibleCountries: ["DE", "IT"] }, true],
  ["remote, elsewhere only", { eligibleCountries: ["US"] }, false],
  ["remote, but nobody knows where", { eligibleCountries: null }, false],
  ["on site in Italy", { workMode: "onsite", country: "IT", eligibleCountries: null }, true],
  ["on site elsewhere", { workMode: "onsite", country: "DE", eligibleCountries: [] }, false],
] as const)("open to Italy: %s", async (_name, { eligibleCountries, ...values }, isOpen) => {
  const world = testCore(env);
  const source = newSource();
  const countries = eligibleCountries && [...eligibleCountries];
  await runSource(world, source, [makePosting({ ...values, eligibleCountries: countries })]);
  expect((await stored(world, source)).job.italyEligible).toBe(isOpen);
});

test("a run is degraded above 20% invalid items, counting the ones we don't keep", async () => {
  const world = testCore(env);
  const three = [makePosting(), makePosting(), makePosting()];
  // 1 of 5, then 2 of 9: the limit itself is still fine.
  const atLimit = await runSource(world, newSource(), three, { invalid: 1, skipped: 1 });
  expect(atLimit).toMatchObject({ source: "ok", run: "ok" });
  const above = await runSource(world, newSource(), three, { invalid: 2, skipped: 4 });
  expect(above).toMatchObject({ source: "degraded", run: "partial" });
});

test("two runs never go on at once, and a dead one doesn't block for ever", async () => {
  const world = testCore(env);
  const { ingest } = world.core.system();
  const start = (instanceId: string) =>
    ingest.startRun({ instanceId, trigger: "cron", sources: [{ key: "alone", adapter: "alone" }] });
  const first = await start("instance-1");
  expect(await start("instance-1"), "the same step, repeated").toEqual(first);
  expect(await start("instance-2")).toEqual({ ok: false, error: { code: "already_running" } });
  world.clock.advance(6 * HOUR + 1);
  expect(await start("instance-3")).toMatchObject({ ok: true });
  world.clock.advance(6 * HOUR + 1); // so that no later test in this file finds it running
});

test("the request budget starts again each day (UTC)", async () => {
  const world = testCore(env, { now: new Date("2026-06-15T23:59:00Z") });
  const { ingest } = world.core.system();
  const sourceKey = newSource();
  await runSource(world, sourceKey, []);
  const take = () => ingest.takeRequest({ sourceKey, perDay: 2 });
  expect([await take(), await take(), await take()]).toEqual([true, true, false]);
  world.clock.advance(2 * 60 * 1000);
  expect(await take()).toBe(true);
});

test("a source that asks for an hour between passes rests until it is over", async () => {
  const world = testCore(env);
  const { ingest } = world.core.system();
  const start = async (instanceId: string) => {
    const sources = [
      { key: "patient", adapter: "patient", minutesBetweenRuns: 60 },
      { key: "eager", adapter: "eager" },
    ];
    const run = await ingest.startRun({ instanceId, trigger: "manual", sources });
    if (!run.ok) throw new Error(run.error.code);
    return run.value;
  };
  const finish = async ({ runId, sourceKeys }: { runId: number; sourceKeys: string[] }) => {
    const counts = { fetched: 0, new: 0, updated: 0, invalid: 0 };
    // A pass that failed was a pass too.
    for (const sourceKey of sourceKeys)
      await ingest.finishSource({ runId, sourceKey, counts, problem: "http_503" });
    await ingest.finishRun(runId);
  };
  const first = await start("rest-1");
  expect(first.sourceKeys.sort()).toEqual(["eager", "patient"]);
  await finish(first);
  world.clock.advance(HOUR / 2);
  const second = await start("rest-2");
  expect(second).toMatchObject({ sourceKeys: ["eager"], restingKeys: ["patient"] });
  await finish(second);
  world.clock.advance(HOUR / 2);
  const third = await start("rest-3");
  expect(third.restingKeys).toEqual([]);
  await finish(third);
});
