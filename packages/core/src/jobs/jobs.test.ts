import { env } from "cloudflare:workers";
import { job } from "@jobdash/db/schema/jobs";
import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import {
  buildFixtureCatalog,
  catalogStatements,
  EVERY_JOB,
  extractAllSkills,
  listAllJobs,
  makeActor,
  makePosting,
  newSource,
  runSource,
  testCore,
  type TestCore,
} from "../testing/index";

const NOW = new Date("2026-06-15T10:00:00Z");
const HOUR = 60 * 60 * 1000;

const titlesOf = (jobs: { title: string }[]) => jobs.map(({ title }) => title).sort();
const find = async (world: TestCore, query: string) =>
  titlesOf(await listAllJobs(world, { query }));

test("a search matches the start of words in the title and the company, whatever the accents", async () => {
  const world = testCore(env);
  await runSource(world, newSource(), [
    makePosting({ companyName: "Città Nuova", title: "Responsabile qualità dell’app" }),
    makePosting({ companyName: "Società Verdi", title: "Sviluppatrice Zeta" }),
    makePosting({ companyName: "Alder & Sons", title: "Sviluppatore Zeta" }),
  ]);
  for (const query of ["qualita", "QUALITÀ", "qualità", "citta nuova", "Nuova responsab"])
    expect(await find(world, query), query).toEqual(["Responsabile qualità dell’app"]);
  expect(await find(world, "dell'app qualita")).toHaveLength(1);
  expect(await find(world, "viluppa"), "the middle of a word").toEqual([]);
  expect(await find(world, "svilupp zeta")).toEqual(["Sviluppatore Zeta", "Sviluppatrice Zeta"]);
  expect(await find(world, "zeta societa")).toEqual(["Sviluppatrice Zeta"]);
});

test("characters with a meaning in the index's own syntax are never an error", async () => {
  const world = testCore(env);
  await runSource(world, newSource(), [
    makePosting({ companyName: "Syntax House", title: "C# Developer" }),
    makePosting({ companyName: "Syntax House", title: "C++ Developer" }),
    makePosting({ companyName: "Syntax House", title: "Full-Stack Node.js Developer" }),
  ]);
  for (const [query, expected] of [
    ["syntax c#", ["C# Developer"]],
    ["syntax c++", ["C++ Developer"]],
    ['syntax "node', ["Full-Stack Node.js Developer"]],
    ["syntax -stack", ["Full-Stack Node.js Developer"]],
    ["syntax full-stack", ["Full-Stack Node.js Developer"]],
    ["syntax* (node.js)", ["Full-Stack Node.js Developer"]],
    ["title:syntax", []],
    ["syntax OR node", []],
    ["syntax NEAR(c, 2)", []],
    ["'; drop table job; --", []],
  ] as const)
    expect(await find(world, query), query).toEqual(expected);
  const everyJob = (await listAllJobs(world)).length;
  for (const query of ['"', "-", "***", " ' ", "()", "+"])
    expect(await find(world, query), `${query} has no words`).toHaveLength(everyJob);
  await expect(find(world, "word ".repeat(500))).resolves.toEqual([]);
});

test("Remote and Italy combine as AND, and a job with an unknown place needs both off", async () => {
  const world = testCore(env);
  const companyName = "Scope Works";
  const place = { eligibleCountries: null, locationText: null };
  await runSource(world, newSource(), [
    makePosting({ companyName, title: "Remote worldwide", eligibleCountries: [] }),
    makePosting({ companyName, title: "Remote Italy", eligibleCountries: ["IT", "FR"] }),
    makePosting({ companyName, title: "Remote USA", eligibleCountries: ["US"] }),
    makePosting({
      companyName,
      title: "Milan office",
      ...place,
      workMode: "onsite",
      country: "IT",
    }),
    makePosting({
      companyName,
      title: "Berlin office",
      ...place,
      workMode: "hybrid",
      country: "DE",
    }),
    makePosting({ companyName, title: "Unknown", ...place, workMode: "unknown" }),
  ]);
  const inScope = async (remote: boolean, italy: boolean) =>
    titlesOf(await listAllJobs(world, { query: companyName, remote, italy }));
  expect(await inScope(true, true)).toEqual(["Remote Italy", "Remote worldwide"]);
  expect(await inScope(true, false)).toEqual(["Remote Italy", "Remote USA", "Remote worldwide"]);
  expect(await inScope(false, true)).toEqual(["Milan office", "Remote Italy", "Remote worldwide"]);
  expect(await inScope(false, false)).toEqual([
    "Berlin office",
    "Milan office",
    "Remote Italy",
    "Remote USA",
    "Remote worldwide",
    "Unknown",
  ]);
});

test("a list says how many jobs are open in all, found or not", async () => {
  const world = testCore(env);
  const { jobs } = world.core.as(await makeActor(world));
  const openJobs = async () => {
    const list = await jobs.search({ ...EVERY_JOB, query: "nothing has this word" });
    if (!list.ok) throw new Error(list.error.code);
    expect(list.value).toMatchObject({ total: 0, pages: 1, jobs: [] });
    return list.value.openJobs;
  };
  const before = await openJobs();
  await runSource(world, newSource(), [makePosting(), makePosting()]);
  expect((await openJobs()) - before).toBe(2);
});

/** Closing arrives with issue #8: until then only a test closes a job. */
const close = (world: TestCore, title: string) =>
  world.db.update(job).set({ closedAt: NOW }).where(eq(job.title, title));

test("a closed job never appears, before or after the index drops it", async () => {
  const world = testCore(env);
  const source = newSource();
  const postings = ["Closing Keeper", "Staying Keeper"].map((title) =>
    makePosting({ companyName: "Shutter Lab", title }),
  );
  await runSource(world, source, postings);
  await close(world, "Closing Keeper");
  const expectGone = async () => {
    expect(await find(world, "shutter")).toEqual(["Staying Keeper"]);
    expect((await listAllJobs(world)).map(({ title }) => title)).not.toContain("Closing Keeper");
  };
  await expectGone();
  await runSource(world, source, []);
  await expectGone();
});

test("a job is found by its new title after a change, and no longer by the old one", async () => {
  const world = testCore(env);
  const source = newSource();
  const posting = makePosting({ companyName: "Retitle Co", title: "Beekeeper" });
  await runSource(world, source, [posting]);
  await runSource(world, source, [{ ...posting, title: "Lockkeeper" }]);
  expect(await find(world, "retitle lockkeeper")).toEqual(["Lockkeeper"]);
  expect(await find(world, "retitle beekeeper")).toEqual([]);
});

test("a run repairs an index that missed some jobs", async () => {
  const world = testCore(env);
  const source = newSource();
  await runSource(world, source, [makePosting({ companyName: "Gap Year", title: "Diver" })]);
  await env.DB.exec("DELETE FROM job_fts");
  expect(await find(world, "gap diver")).toEqual([]);
  await runSource(world, source, []);
  expect(await find(world, "gap diver")).toEqual(["Diver"]);
});

test("the list sorts by title, company or date, both ways", async () => {
  const world = testCore(env);
  await runSource(world, newSource(), [
    makePosting({ companyName: "Sort Beta", title: "alpha", postedAt: new Date("2026-06-03") }),
    makePosting({ companyName: "SORT Àlfa", title: "Gamma", postedAt: new Date("2026-06-01") }),
    makePosting({ companyName: "Sort Zeta", title: "Beta", postedAt: new Date("2026-06-02") }),
  ]);
  const sorted = async (sort: "title" | "company" | "posted", direction: "asc" | "desc") =>
    (await listAllJobs(world, { query: "sort", sort, direction })).map(({ title }) => title);
  expect(await sorted("title", "asc")).toEqual(["alpha", "Beta", "Gamma"]);
  expect(await sorted("title", "desc")).toEqual(["Gamma", "Beta", "alpha"]);
  expect(await sorted("company", "asc")).toEqual(["Gamma", "alpha", "Beta"]);
  expect(await sorted("company", "desc")).toEqual(["Beta", "alpha", "Gamma"]);
  expect(await sorted("posted", "asc")).toEqual(["Gamma", "Beta", "alpha"]);
  expect(await sorted("posted", "desc")).toEqual(["alpha", "Beta", "Gamma"]);
});

test("a job is new for a day after we first saw it, but not when it came with a source's backlog", async () => {
  const world = testCore(env);
  const source = newSource();
  const companyName = "Fresh Paint";
  const old = makePosting({ companyName, title: "Backlog" });
  await runSource(world, source, [old]);
  await runSource(world, source, [old, makePosting({ companyName, title: "Arrival" })]);
  const newOnes = async () =>
    (await listAllJobs(world, { query: "fresh paint" }))
      .filter(({ isNew }) => isNew)
      .map(({ title }) => title);
  expect(await newOnes()).toEqual(["Arrival"]);
  world.clock.advance(23 * HOUR);
  expect(await newOnes()).toEqual(["Arrival"]);
  world.clock.advance(HOUR);
  expect(await newOnes()).toEqual([]);
});

test("the list names the sources without a good run for 48 hours, unless they never had one", async () => {
  const world = testCore(env);
  const [stale, never, off] = [newSource(), newSource(), newSource()];
  await runSource(world, stale, []);
  await runSource(world, never, [], { problem: "http_503" });
  await runSource(world, off, []);
  await env.DB.prepare("UPDATE source SET enabled = 0 WHERE key = ?").bind(off).run();
  const { jobs } = world.core.as(await makeActor(world));
  const staleSources = async () => {
    const list = await jobs.search(EVERY_JOB);
    if (!list.ok) throw new Error(list.error.code);
    return list.value.staleSources.filter((name) => [stale, never, off].includes(name));
  };
  world.clock.advance(47 * HOUR);
  await runSource(world, stale, [], { problem: "http_503" });
  expect(await staleSources()).toEqual([]);
  world.clock.advance(HOUR);
  expect(await staleSources()).toEqual([stale]);
  await runSource(world, stale, []);
  expect(await staleSources()).toEqual([]);
});

test("pages of 25 hold every job once in every order, also when many share a date or a title", async () => {
  const world = testCore(env, { now: NOW });
  const catalog = buildFixtureCatalog({ count: 60, seed: 1, now: NOW }).map((row) => ({
    ...row,
    company: { ...row.company, name: "Pager Works", nameKey: "pager works" },
    job: { ...row.job, postedAt: NOW },
  }));
  await world.db.batch(catalogStatements(world.db, catalog));
  const { jobs } = world.core.as(await makeActor(world));
  const page = (n: number) => jobs.search({ ...EVERY_JOB, query: "pager", page: n });
  expect(await page(1)).toMatchObject({ value: { total: 60, pages: 3, from: 1, to: 25 } });
  expect(await page(3)).toMatchObject({ value: { total: 60, pages: 3, from: 51, to: 60 } });
  expect(await page(4), "after the last page").toMatchObject({ value: { pages: 3, jobs: [] } });
  for (const sort of ["posted", "title", "company"] as const)
    for (const direction of ["asc", "desc"] as const) {
      const ids = (await listAllJobs(world, { query: "pager", sort, direction })).map(
        ({ id }) => id,
      );
      expect(ids).toHaveLength(60);
      expect(new Set(ids).size, `${sort} ${direction}`).toBe(60);
    }
});

/** The open job with this title. */
async function jobCalled(world: TestCore, title: string) {
  const found = (await listAllJobs(world)).find((one) => one.title === title);
  if (!found) throw new Error(`No open job is called ${title}`);
  return found;
}

test("a job's detail is its row with the sanitised description", async () => {
  const world = testCore(env);
  await runSource(world, newSource(), [
    makePosting({
      title: "Detail Keeper",
      descriptionHtml: `<h2>About</h2><p onclick="alert(1)">Boats</p><script>alert(1)</script>`,
    }),
  ]);
  const { jobs } = world.core.as(await makeActor(world));
  const row = await jobCalled(world, "Detail Keeper");
  expect(await jobs.detail({ id: row.id })).toEqual({
    ok: true,
    value: { ...row, descriptionHtml: "<h3>About</h3><p>Boats</p>", closedAt: null },
  });
});

test("a closed job's detail is not found, just like one that never existed", async () => {
  const world = testCore(env);
  await runSource(world, newSource(), [makePosting({ title: "Vanishing Keeper" })]);
  const { id } = await jobCalled(world, "Vanishing Keeper");
  await close(world, "Vanishing Keeper");
  const notFound = { ok: false, error: { code: "not_found" } };
  for (const role of ["user", "member"] as const) {
    const { jobs } = world.core.as(await makeActor(world, role));
    expect(await jobs.detail({ id }), role).toEqual(notFound);
    expect(await jobs.detail({ id: 999_999_999 }), role).toEqual(notFound);
  }
});

test("a job whose description was removed still has a detail", async () => {
  const world = testCore(env);
  await runSource(world, newSource(), [makePosting({ title: "Pruned Keeper" })]);
  await env.DB.exec("DELETE FROM posting_description");
  const { id } = await jobCalled(world, "Pruned Keeper");
  const { jobs } = world.core.as(await makeActor(world));
  expect(await jobs.detail({ id })).toMatchObject({ ok: true, value: { descriptionHtml: null } });
});

test("a search finds a job by its skills and its role, whatever name the posting used", async () => {
  const world = testCore(env);
  await runSource(world, newSource(), [
    makePosting({
      companyName: "Alias House",
      title: "Programmatore back end",
      descriptionHtml: "<p>NodeJS, k8s, PowerBI, Golang e database relazionali</p>",
    }),
    makePosting({ companyName: "Alias House", title: "Beekeeper", descriptionHtml: "<p>Bees</p>" }),
  ]);
  expect(await find(world, "alias kubernetes")).toEqual([]);
  await extractAllSkills(world);
  const found = ["Programmatore back end"];
  for (const query of [
    ...["Kubernetes", "k8s", "Node.js", "nodejs", "node js"],
    ...["Power BI", "PowerBI", "Go", "Golang"],
    ...["relational databases", "Database relazionali", "Back-end Developer", "sviluppatore"],
  ])
    expect(await find(world, `alias ${query}`), query).toEqual(found);
});

test("a run's repair puts back the skills that the index has lost", async () => {
  const world = testCore(env);
  const source = newSource();
  const posting = makePosting({ companyName: "Lost Labels", descriptionHtml: "<p>Kafka</p>" });
  await runSource(world, source, [posting]);
  await extractAllSkills(world);
  await env.DB.exec("UPDATE job_fts SET skill_labels = '', role_labels = ''");
  expect(await find(world, "lost kafka")).toEqual([]);
  await runSource(world, source, [posting]);
  expect(await find(world, "lost kafka")).toHaveLength(1);
});

test("a job lists its skills in both languages, the heaviest first", async () => {
  const world = testCore(env);
  await runSource(world, newSource(), [
    makePosting({
      companyName: "Chip Shop",
      descriptionHtml: "<p>Teamwork, English, microservices and AWS</p>",
    }),
  ]);
  await extractAllSkills(world);
  const [row] = await listAllJobs(world, { query: "chip shop" });
  expect(row?.skills).toEqual([
    { slug: "aws", label: { en: "AWS", it: "AWS" }, isOnCv: false },
    { slug: "microservices", label: { en: "Microservices", it: "Microservizi" }, isOnCv: false },
    { slug: "english", label: { en: "English", it: "Inglese" }, isOnCv: false },
    { slug: "teamwork", label: { en: "Teamwork", it: "Lavoro di squadra" }, isOnCv: false },
  ]);
  const detail = await world.core.as(await makeActor(world)).jobs.detail({ id: row?.id ?? 0 });
  expect(detail).toMatchObject({ ok: true, value: { skills: row?.skills } });
});
