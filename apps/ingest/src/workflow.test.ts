import { createScheduledController, introspectWorkflow } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { http as msw, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, test } from "vitest";
import { EVERY_JOB, makeActor, makeOwner, makeUser, testCore } from "@jobdash/core/testing";
import { companies } from "../config/companies";
import { fictionalCompanies } from "../config/fictional-companies";
import { boardsOf } from "./adapters/boards";
import { adapters } from "./adapters/index";
import page1 from "./adapters/jobicy/fixtures/page-1.json";
import page2 from "./adapters/jobicy/fixtures/page-2.json";
import { network } from "./testing/network";
import { iprogrammatori } from "./adapters/iprogrammatori/index";
import { jobicy } from "./adapters/jobicy/index";
import { sourcesIn } from "./run-ingest";
import worker from "./worker";

const allSources = [...adapters];
const realCompanies = [...companies];
const realLimits = jobicy.limits;
const realItalianLimits = iprogrammatori.limits;
const FEED = "https://jobicy.com/api/jobs";
const today = () => new Date().toISOString().slice(0, 10);

/** Starts a run through its binding, without the real waits, and gives what it reports at the end. */
async function run(start: () => Promise<unknown>) {
  await using workflow = await introspectWorkflow(env.INGEST);
  await workflow.modifyAll((instance) => instance.disableRetryDelays());
  await start();
  const [instance, ...others] = await workflow.get();
  if (!instance) throw new Error("No run was started");
  expect(others).toEqual([]);
  await instance.waitForStatus("complete");
  return (await instance.getOutput()) as unknown;
}
const byHand = () => env.INGEST.create({ params: { kind: "run", trigger: "manual" } });

/** Jobicy answers with the fixture, dated today: expired jobs aren't stored. */
const answerWithFixture = () => {
  network.use(msw.get(FEED, ({ request }) => jobicy.recorded(new URL(request.url), Date.now())));
};

beforeEach(() => {
  jobicy.limits = { requestsPerDay: 100 }; // these runs follow each other within seconds
  adapters.splice(0, adapters.length, jobicy);
  companies.splice(0);
  // Every posting that Jobicy is asked about is still open, unless a test says otherwise.
  network.use(msw.get(`${FEED}/status`, ({ request }) => jobicy.recorded(new URL(request.url), 0)));
});
afterEach(() => {
  jobicy.limits = realLimits;
  iprogrammatori.limits = realItalianLimits;
  adapters.splice(0, adapters.length, ...allSources);
  companies.splice(0, companies.length, ...realCompanies);
});

test("a run reads every page and stores the jobs, and a second one adds none", async () => {
  answerWithFixture();
  expect(await run(byHand)).toEqual({
    status: "ok",
    sources: { jobicy: { status: "ok", fetched: 16, new: 6, updated: 0, invalid: 0 } },
    salariesRead: 0,
    skillsRead: 6,
    aggregated: [today()],
    rolledUp: [],
    pruned: { descriptions: 0, postings: 0, runs: 0 },
    purged: {},
    guests: expect.objectContaining({ failed: 0 }) as unknown,
  });
  expect(await run(byHand)).toMatchObject({
    status: "ok",
    sources: { jobicy: { new: 0 } },
    skillsRead: 0,
  });

  const world = testCore(env);
  const list = await world.core.as(await makeActor(world)).jobs.search(EVERY_JOB);
  expect(list).toMatchObject({ ok: true, value: { total: 6 } });
});

test("the run ends by deleting guests who stayed away, and nobody else", async () => {
  answerWithFixture();
  const { db, ids } = testCore(env);
  const world = { db, ids, clock: { now: () => Date.now() } };
  const long = Date.now() - 32 * 24 * 60 * 60_000;
  const [away, active, member] = [
    await makeUser(world),
    await makeUser(world),
    await makeUser(world, { role: "member" }),
  ];
  const setSeen = env.DB.prepare("UPDATE user SET last_active_at = ? WHERE id = ?");
  await env.DB.batch([
    setSeen.bind(long, away.id),
    setSeen.bind(Date.now(), active.id),
    setSeen.bind(long, member.id),
  ]);
  const left = async () => {
    const { results } = await env.DB.prepare("SELECT id FROM user WHERE id IN (?, ?, ?)")
      .bind(away.id, active.id, member.id)
      .all<{ id: string }>();
    return results.map(({ id }) => id).sort();
  };

  await env.DB.exec("ALTER TABLE user RENAME COLUMN last_active_at TO gone");
  try {
    expect(await run(byHand), "a failure here costs the sync nothing").toMatchObject({
      status: "ok",
      sources: { jobicy: { status: "ok" } },
      guests: null,
    });
  } finally {
    await env.DB.exec("ALTER TABLE user RENAME COLUMN gone TO last_active_at");
  }
  const [last] = (await env.DB.prepare("SELECT status FROM ingest_run ORDER BY id DESC").all())
    .results;
  expect(last).toEqual({ status: "ok" });
  expect(await left()).toHaveLength(3);

  expect(await run(byHand)).toMatchObject({ status: "ok", guests: { failed: 0 } });
  expect(await left()).toEqual([active.id, member.id].sort());
});

test("the run prunes what is no longer kept, and a failure there costs it nothing", async () => {
  answerWithFixture();
  await run(byHand);
  const long = Date.now() - 400 * 24 * 60 * 60_000;
  const old = env.DB.prepare(
    "INSERT INTO ingest_run (id, trigger, status, started_at) VALUES (80000, 'cron', 'ok', ?)",
  );
  await old.bind(long).run();
  const isLeft = () => env.DB.prepare("SELECT id FROM ingest_run WHERE id = 80000").first();

  await env.DB.exec("ALTER TABLE posting_description RENAME COLUMN posting_id TO gone");
  try {
    // The jobs themselves can't be saved without that column either, so nothing is read.
    await env.DB.exec("UPDATE source SET enabled = 0");
    expect(await run(byHand)).toMatchObject({ status: "nothing_read", pruned: null, purged: {} });
  } finally {
    await env.DB.exec("ALTER TABLE posting_description RENAME COLUMN gone TO posting_id");
    await switchOn();
  }
  expect(await isLeft()).not.toBeNull();
  const last = await env.DB.prepare(
    "SELECT status FROM ingest_run WHERE id <> 80000 ORDER BY id DESC",
  ).first();
  expect(last, "it is over all the same").not.toEqual({ status: "running" });

  expect(await run(byHand)).toMatchObject({ status: "ok", pruned: { descriptions: 0, runs: 1 } });
  expect(await isLeft()).toBeNull();
});

test("insights that fail make the run partial, leave the sources alone, and are caught up", async () => {
  answerWithFixture();
  await run(byHand);
  const isComplete = async () => {
    const day = env.DB.prepare("SELECT completed_at FROM market_day WHERE day = ?").bind(today());
    return (await day.first("completed_at")) !== null;
  };
  expect(await isComplete()).toBe(true);

  await env.DB.exec("ALTER TABLE market_stat RENAME COLUMN sample_size TO gone");
  try {
    expect(await run(byHand)).toMatchObject({
      status: "partial",
      sources: { jobicy: { status: "ok" } },
      aggregated: null,
      pruned: { descriptions: 0 },
    });
  } finally {
    await env.DB.exec("ALTER TABLE market_stat RENAME COLUMN gone TO sample_size");
  }
  const last = await env.DB.prepare(
    `SELECT r.status AS run, s.status AS source FROM ingest_run r
     JOIN source_run s ON s.ingest_run_id = r.id ORDER BY r.id DESC`,
  ).first();
  expect(last).toEqual({ run: "partial", source: "ok" });
  expect(await isComplete(), "a day that is half written").toBe(false);

  // The job was already there yesterday, and nobody has worked that day out.
  const yesterday = Date.now() - 24 * 60 * 60_000;
  await env.DB.prepare("UPDATE job SET first_seen_at = ? WHERE id = (SELECT min(id) FROM job)")
    .bind(yesterday)
    .run();
  expect(await run(byHand)).toMatchObject({
    status: "ok",
    aggregated: [new Date(yesterday).toISOString().slice(0, 10), today()],
  });
  expect(await isComplete()).toBe(true);
});

/** The owner asks for a source to be purged, as its page does. */
async function askToPurge({ key, name } = { key: "jobicy", name: "Jobicy" }) {
  const { db, ids, core } = testCore(env);
  const clock = { now: () => Date.now() };
  const owner = await makeOwner({ db, ids, clock });
  // `core` has the tests' clock, which is behind, so this sign-in is fresh.
  const asked = await core.as(owner).admin.sources.purge({ key, name });
  expect(asked).toMatchObject({ ok: true });
}
const purge = () => env.INGEST.create({ params: { kind: "purge" } });
const jobicyHas = async () => {
  const row = await env.DB.prepare(
    "SELECT count(*) AS postings FROM posting WHERE source_key = 'jobicy'",
  ).first();
  const { objects } = await env.FILES.list({ prefix: "raw/jobicy/" });
  return { ...row, files: objects.length };
};
const switchOn = () => env.DB.exec("UPDATE source SET enabled = 1 WHERE key = 'jobicy'");

test("a purge deletes everything a source left, in a Workflow of its own", async () => {
  answerWithFixture();
  await run(byHand);
  const before = await jobicyHas();
  expect(before).toMatchObject({ postings: 6 });
  expect(before.files).toBeGreaterThan(0);
  expect(await run(purge), "nobody asked for one").toEqual({ purged: {} });
  expect(await jobicyHas()).toEqual(before);

  await askToPurge();
  expect(await run(purge)).toEqual({ purged: { jobicy: 6 } });
  expect(await jobicyHas()).toEqual({ postings: 0, files: 0 });
  await switchOn();
});

test("a purge that failed is done at the end of the next run, and costs that run nothing", async () => {
  answerWithFixture();
  await run(byHand);
  await askToPurge();
  await env.DB.exec("ALTER TABLE posting RENAME COLUMN apply_url TO gone");
  try {
    expect(await run(purge)).toEqual({ purged: { jobicy: "failed" } });
  } finally {
    await env.DB.exec("ALTER TABLE posting RENAME COLUMN gone TO apply_url");
  }
  expect(await jobicyHas()).toMatchObject({ postings: 6 });

  // It has just been at work, so a run waits, and longer than a purge that died can hold it back.
  await using workflow = await introspectWorkflow(env.INGEST);
  await workflow.modifyAll((instance) => instance.disableSleeps());
  await byHand();
  const [held] = await workflow.get();
  expect(await held?.waitForStepResult({ name: "start run: 15" })).toMatchObject({ ok: false });
  await held?.waitForStatus("complete");
  expect(await held?.getOutput()).toEqual({ status: "purging" });
  await workflow.dispose();

  await env.DB.exec("UPDATE source SET purge_worked_at = 0 WHERE key = 'jobicy'");
  expect(await run(byHand)).toMatchObject({ status: "nothing_read", purged: { jobicy: 6 } });
  expect(await jobicyHas()).toEqual({ postings: 0, files: 0 });
  await switchOn();
});

test("a purge asked for during a run is left to that run", async () => {
  answerWithFixture();
  await run(byHand);
  await askToPurge();
  const going = env.DB.prepare(
    "INSERT INTO ingest_run (id, trigger, status, started_at) VALUES (90000, 'cron', 'running', ?)",
  );
  await going.bind(Date.now()).run();
  expect(await run(purge)).toEqual({ purged: { jobicy: "waiting" } });
  expect(await jobicyHas()).toMatchObject({ postings: 6 });
  await env.DB.exec("DELETE FROM ingest_run WHERE id = 90000");
  expect(await run(purge)).toEqual({ purged: { jobicy: 6 } });
  await switchOn();
});

test("a dictionary step that fails costs only the skills, until the next run", async () => {
  answerWithFixture();
  const [setting] = (await env.DB.prepare("SELECT value FROM app_setting").all<{ value: string }>())
    .results;
  await run(byHand);
  await env.DB.exec("UPDATE job SET skills_status = 'pending'");
  await env.DB.exec("UPDATE app_setting SET value = 'broken'");
  try {
    expect(await run(byHand)).toMatchObject({ status: "ok", skillsRead: null });
  } finally {
    await env.DB.prepare("UPDATE app_setting SET value = ?").bind(setting?.value).run();
  }
  expect(await run(byHand)).toMatchObject({ status: "ok", skillsRead: 6 });
});

test("a source that fails doesn't take the others or the run down", async () => {
  answerWithFixture();
  let attempts = 0;
  adapters.push({
    key: "broken",
    limits: { requestsPerDay: 10 },
    fetchPage: () => {
      attempts++;
      return Promise.reject(new Error("http_503"));
    },
    closeAfterMissedRuns: null,
    recorded: () => Response.json(null),
  });
  expect(await run(byHand)).toMatchObject({
    status: "partial",
    sources: { jobicy: { status: "ok" }, broken: { status: "failed", problem: "http_503" } },
  });
  expect(attempts, "one try and three more").toBe(4);
});

test("a posting that left the feed closes only when Jobicy says so", async () => {
  answerWithFixture();
  await run(byHand);
  const world = testCore(env);
  const actor = await makeActor(world);
  const count = async () => {
    const list = await world.core.as(actor).jobs.search(EVERY_JOB);
    return list.ok && list.value.total;
  };
  expect(await count()).toBe(6);

  const answerStatus = (status: string) => {
    network.use(
      msw.get(`${FEED}/status`, ({ request }) => {
        const ids = new URL(request.url).searchParams.get("ids")?.split(",") ?? [];
        return HttpResponse.json({ jobs: ids.map((id) => ({ id: Number(id), status })) });
      }),
    );
  };
  // The second page is gone from the feed, with its three jobs.
  const feed = (await jobicy.recorded(new URL(FEED), Date.now()).json()) as typeof page1;
  network.use(msw.get(FEED, () => HttpResponse.json({ ...feed, nextCursor: null })));
  network.use(msw.get(`${FEED}/status`, () => new HttpResponse(null, { status: 404 })));
  expect(await run(byHand)).toMatchObject({
    sources: { jobicy: { status: "failed", problem: "http_404", fetched: 8 } },
  });
  answerStatus("unknown");
  await run(byHand);
  expect(await count()).toBe(6);
  answerStatus("closed");
  expect(await run(byHand)).toMatchObject({ status: "ok" });
  expect(await count()).toBe(3);

  answerWithFixture();
  await run(byHand);
  expect(await count(), "all of them are back in the feed").toBe(6);
});

test("a page that fails once is read again", async () => {
  answerWithFixture();
  network.use(msw.get(FEED, () => new HttpResponse(null, { status: 503 }), { once: true }));
  expect(await run(byHand)).toMatchObject({ sources: { jobicy: { status: "ok", fetched: 16 } } });
});

test("a feed whose items we can't read is degraded", async () => {
  const jobs = page1.jobs.map(({ jobTitle, ...job }) => ({ ...job, title: jobTitle }));
  network.use(msw.get(FEED, () => HttpResponse.json({ ...page1, jobs, nextCursor: null })));
  expect(await run(byHand)).toMatchObject({
    status: "partial",
    sources: { jobicy: { status: "degraded", invalid: 8 } },
  });
});

test("the cron starts one run, and only one for the same time", async () => {
  answerWithFixture();
  const fire = () =>
    worker.scheduled(
      createScheduledController({
        cron: "17 3 * * *",
        scheduledTime: new Date("2026-06-15T03:17:00Z"),
      }),
      env,
    );
  const report = await run(async () => {
    await fire();
    await fire();
  });
  expect(report).toMatchObject({ status: "ok" });
});

test("Jobicy is read at most once an hour, whoever starts the run", async () => {
  jobicy.limits = realLimits;
  let requests = 0;
  network.use(
    msw.get(FEED, () => {
      requests++;
      return HttpResponse.json(page2);
    }),
  );
  await run(byHand); // the tests before this one may have read it already
  requests = 0;
  expect(await run(byHand)).toMatchObject({
    status: "nothing_read",
    sources: { jobicy: { status: "resting" } },
  });
  expect(requests).toBe(0);
});

test("an answer that won't change is asked for once, and its code is kept", async () => {
  let requests = 0;
  network.use(
    msw.get(FEED, () => {
      requests++;
      return new HttpResponse(null, { status: 404 });
    }),
  );
  expect(await run(byHand)).toMatchObject({
    status: "failed",
    sources: { jobicy: { status: "failed", problem: "http_404" } },
  });
  expect(requests).toBe(1);
});

/** What the fictional companies' boards answer, and which were asked, in order. */
function answerWithBoards({ broken }: { broken?: string } = {}) {
  const asked: string[] = [];
  const now = Date.now();
  for (const board of boardsOf(fictionalCompanies)) {
    const slug = board.key.split(":")[1] ?? "";
    network.use(
      // The slug ends the path, or starts the host.
      msw.get(new RegExp(`^https://(.+/${slug}(/jobs)?$|${slug}\\.)`), ({ request }) => {
        const { hostname } = new URL(request.url);
        asked.push(`${hostname} ${slug}`);
        return slug === broken
          ? new HttpResponse(null, { status: 503 })
          : board.recorded(new URL(request.url), now);
      }),
    );
  }
  return asked;
}

test("iProgrammatori.it's feed closes nothing, however long it is empty or cut off", async () => {
  iprogrammatori.limits = { requestsPerDay: 100 };
  adapters.splice(0, adapters.length, iprogrammatori);
  const whole = await iprogrammatori.recorded(new URL("https://feed.example"), Date.now()).text();
  const readAs = (body: string) => {
    network.use(msw.get(/^https:\/\/www\.iprogrammatori\.it\//, () => HttpResponse.text(body)));
    return run(byHand);
  };
  expect(await readAs(whole)).toMatchObject({
    sources: { iprogrammatori: { status: "ok", fetched: 16, new: 11, invalid: 0 } },
  });
  // One more than the runs that a job may be missing from.
  for (let n = 0; n < 8; n++)
    expect(
      await readAs(n % 2 ? whole.slice(0, -200) : "<iprogrammatori></iprogrammatori>"),
    ).toMatchObject({
      sources: { iprogrammatori: { status: "failed", problem: "unexpected_answer" } },
    });
  const { results } = await env.DB.prepare(
    "SELECT count(*) AS open FROM posting WHERE source_key = 'iprogrammatori' AND closed_at IS NULL",
  ).run();
  expect(results).toEqual([{ open: 11 }]);
});

test("one broken board fails alone, and the next one of its system waits for it", async () => {
  adapters.splice(0);
  companies.push(...fictionalCompanies);
  const asked = answerWithBoards({ broken: "velaria" });
  expect(await run(byHand)).toEqual({
    status: "partial",
    sources: {
      "ashby:velaria": {
        status: "failed",
        problem: "http_503",
        fetched: 0,
        new: 0,
        updated: 0,
        invalid: 0,
      },
      "ashby:mosaico": { status: "ok", fetched: 2, new: 1, updated: 0, invalid: 0 },
      "greenhouse:fiordo": { status: "ok", fetched: 5, new: 2, updated: 0, invalid: 0 },
      "lever:cantiere-nove": { status: "ok", fetched: 5, new: 3, updated: 0, invalid: 0 },
      "recruitee:pontile-studio": { status: "ok", fetched: 4, new: 2, updated: 0, invalid: 0 },
      "workable:altopiano": { status: "ok", fetched: 4, new: 2, updated: 0, invalid: 0 },
    },
    salariesRead: 0,
    skillsRead: 10,
    aggregated: [today()],
    rolledUp: [],
    pruned: { descriptions: 0, postings: 0, runs: 0 },
    purged: {},
    guests: expect.objectContaining({ failed: 0 }) as unknown,
  });
  const asksOf = (host: string) => asked.filter((ask) => ask.startsWith(host));
  expect(asksOf("api.ashbyhq.com"), "one try and three more, and only then the other").toEqual([
    ...Array.from({ length: 4 }, () => "api.ashbyhq.com velaria"),
    "api.ashbyhq.com mosaico",
  ]);
  expect(asksOf("boards-api.greenhouse.io")).toEqual(["boards-api.greenhouse.io fiordo"]);
  expect(asksOf("api.eu.lever.co")).toEqual(["api.eu.lever.co cantiere-nove"]);
  // A second run on the same day leaves the companies alone.
  expect(await run(byHand)).toMatchObject({ status: "nothing_read" });
  expect(asked).toHaveLength(9);
});

test.each([
  { key: "recruitee:pontile-studio", name: "Pontile Studio" },
  { key: "workable:altopiano", name: "Altopiano" },
])(
  "$key has the budget, the switch, the purge and the pruning of any source",
  async (source) => {
    const { key } = source;
    adapters.splice(0);
    companies.push(...fictionalCompanies.filter(({ name }) => name === source.name));
    const asked = answerWithBoards();
    const exec = (sql: string) => env.DB.prepare(sql).bind(key).run();
    /** The next day, as far as this source knows. */
    const nextDay = async () => {
      await exec("DELETE FROM source_run WHERE source_key = ?");
      await exec("UPDATE source SET request_count = 0 WHERE key = ?");
      asked.splice(0);
    };
    const has = () =>
      env.DB.prepare(
        `SELECT count(*) AS postings, count(d.posting_id) AS texts, sum(p.is_backlog) AS backlog,
        sum(p.closed_at IS NULL) AS open, (SELECT request_count FROM source WHERE key = ?1) AS requests
       FROM posting p LEFT JOIN posting_description d ON d.posting_id = p.id WHERE p.source_key = ?1`,
      )
        .bind(key)
        .first();
    await nextDay();
    await run(byHand);

    await askToPurge(source);
    expect(await run(purge)).toEqual({ purged: { [key]: 2 } });
    expect(await has()).toMatchObject({ postings: 0 });
    expect((await env.FILES.list({ prefix: `raw/${key}/` })).objects).toEqual([]);

    // Read for the first time once more.
    await exec("UPDATE source SET enabled = 1 WHERE key = ?");
    await nextDay();
    expect(await run(byHand)).toMatchObject({ sources: { [key]: { status: "ok", new: 2 } } });
    const whole = { postings: 2, texts: 2, backlog: 2, open: 2, requests: 1 };
    expect(await has()).toEqual(whole);
    expect(await run(byHand), "once a day").toMatchObject({ status: "nothing_read" });
    expect(asked).toHaveLength(1);

    // Switched off, while its jobs closed long ago.
    await exec("UPDATE source SET enabled = 0 WHERE key = ?");
    await nextDay();
    const long = Date.now() - 91 * 24 * 60 * 60_000;
    await exec(
      `UPDATE posting SET closed_at = ${long}, close_reason = 'absent' WHERE source_key = ?`,
    );
    await exec(
      `UPDATE job SET closed_at = ${long} WHERE id IN (SELECT job_id FROM posting WHERE source_key = ?)`,
    );
    expect(await run(byHand)).toMatchObject({
      status: "nothing_read",
      pruned: { descriptions: 2, postings: 0 },
    });
    expect(asked).toEqual([]);
    expect(await has()).toMatchObject({ postings: 2, texts: 0, open: 0 });

    await exec("UPDATE source SET enabled = 1 WHERE key = ?");
    expect(await run(byHand)).toMatchObject({ sources: { [key]: { new: 0, updated: 2 } } });
    expect(await has(), "listed again, with their texts").toEqual(whole);
  },
  20_000,
);

test("a board that now belongs to another company is asked for once a day", async () => {
  adapters.splice(0);
  companies.push(...fictionalCompanies.slice(0, 1).map((one) => ({ ...one, slug: "passed-on" })));
  let requests = 0;
  network.use(
    msw.get(/^https:\/\/api\.ashbyhq\.com\//, () => {
      requests++;
      return HttpResponse.json({ jobs: [{ descriptionPlain: "Tessera builds roofs." }] });
    }),
  );
  expect(await run(byHand)).toMatchObject({
    sources: { "ashby:passed-on": { status: "failed", problem: "wrong_company" } },
  });
  expect(requests).toBe(1);
});

test("a list that can't be read costs the boards one run, and no job", async () => {
  adapters.splice(0);
  const world = testCore(env);
  const actor = await makeActor(world);
  const openJobs = async () => {
    const list = await world.core.as(actor).jobs.search(EVERY_JOB);
    return list.ok && list.value.total;
  };
  const before = await openJobs();
  const [company] = fictionalCompanies;
  companies.push({ ...company, slug: "not a slug" } as (typeof companies)[number]);
  expect(await run(byHand)).toMatchObject({ status: "nothing_read", sources: {} });
  companies.splice(0);
  expect(await run(byHand)).toMatchObject({ status: "nothing_read", sources: {} });
  expect(await openJobs()).toBe(before);
});

test("both company lists can be read, and no company is on both", () => {
  expect(boardsOf(realCompanies)).toHaveLength(realCompanies.length);
  expect(boardsOf(fictionalCompanies)).toHaveLength(fictionalCompanies.length);
  const names = new Set(realCompanies.map(({ name }) => name));
  expect(fictionalCompanies.filter(({ name }) => names.has(name))).toEqual([]);
});

test("outside production a run reads the companies that don't exist", () => {
  companies.push(...realCompanies);
  const keys = (appEnv: "production" | "preview" | "local") =>
    sourcesIn(appEnv).flatMap(({ key, board }) => (board ? [key] : []));
  const fictional = [
    "ashby:velaria",
    "ashby:mosaico",
    "greenhouse:fiordo",
    "lever:cantiere-nove",
    "recruitee:pontile-studio",
    "workable:altopiano",
  ];
  expect(keys("preview")).toEqual(fictional);
  expect(keys("local")).toEqual(fictional);
  expect(keys("production")).toEqual(realCompanies.map(({ ats, slug }) => `${ats}:${slug}`));
});
