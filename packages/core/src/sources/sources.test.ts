import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import {
  listAllJobs,
  makeActor,
  makeOwner,
  makePosting,
  newSource,
  runBoards,
  runSource,
  testCore,
  type TestCore,
} from "../testing/index";

const DAY = 24 * 60 * 60 * 1000;

/** What the owner sees of every source, by its key. */
async function ownersList(world: TestCore) {
  const found = await world.core.as(await makeOwner(world)).admin.sources.list();
  if (!found.ok) throw new Error(found.error.code);
  const { feeds, ats } = found.value;
  return new Map(
    [...feeds, ...ats.flatMap(({ boards }) => boards)].map((source) => [source.key, source]),
  );
}
async function runsBySource(world: TestCore) {
  const sources = await ownersList(world);
  return (key: string) => sources.get(key)?.runs ?? [];
}

test("each source has its credit, its last run and how many of its jobs are open", async () => {
  const world = testCore(env);
  const { sources } = world.core.as(await makeActor(world));
  const list = async () => {
    const found = await sources.list();
    if (!found.ok) throw new Error(found.error.code);
    return new Map(found.value.feeds.map((source) => [source.key, source]));
  };
  expect((await list()).get("remoteok"), "before its first run").toEqual({
    key: "remoteok",
    name: "Remote OK",
    url: "https://remoteok.com",
    rel: "noopener", // its terms ask for a link that search engines follow
    isOn: true,
    openJobs: 0,
    lastRun: null,
  });

  const postings = [makePosting(), makePosting(), makePosting()];
  const [closed] = postings.map(({ sourceId }) => sourceId) as [string];
  await runSource(world, "remoteok", postings, { skipped: 5 });
  world.clock.advance(DAY);
  const startedAt = new Date(world.clock.now());
  await runSource(world, "remoteok", postings, { closed: [closed], invalid: 1, skipped: 6 });
  await runSource(world, newSource(), [makePosting()]);

  const after = await list();
  expect(after.get("remoteok")).toMatchObject({
    openJobs: 2,
    lastRun: { status: "ok", startedAt, fetched: 10, new: 0, closed: 1 },
  });
  expect(after.get("jobicy")).toMatchObject({ openJobs: 0, lastRun: null });
  expect([...after.keys()].sort()).toEqual([
    "iprogrammatori",
    "jobicy",
    "remoteok",
    "weworkremotely",
  ]);

  await env.DB.prepare("UPDATE source SET enabled = 0 WHERE key = 'remoteok'").run();
  expect((await list()).get("remoteok")).toMatchObject({ isOn: false, openJobs: 2 });
});

test("the owner sees the last 14 runs of each source, the newest first", async () => {
  const world = testCore(env);
  const [busy, broken] = [newSource(), newSource()];
  for (let n = 1; n <= 15; n++) {
    await runSource(world, busy, [], { skipped: n });
    world.clock.advance(DAY);
  }
  const { runId } = await runSource(world, broken, [], { problem: "http_503" });

  const runsOf = await runsBySource(world);
  expect(runsOf(busy).map(({ fetched }) => fetched)).toEqual(
    Array.from({ length: 14 }, (_, n) => 15 - n),
  );
  expect(runsOf(broken)).toEqual([
    {
      id: expect.any(Number) as number,
      ingestRunId: runId,
      sourceKey: broken,
      startedAt: new Date(world.clock.now() - 5_000),
      trigger: "manual",
      status: "failed",
      problem: "http_503",
      fetched: 0,
      new: 0,
      updated: 0,
      closed: 0,
      reopened: 0,
      invalid: 0,
      durationMs: 5_000,
    },
  ]);
});

test("the boards of companies stand under the ATS that hosts them", async () => {
  const world = testCore(env);
  const { sources, admin } = world.core.as(await makeOwner(world));
  const [fiordo, velaria] = [[makePosting(), makePosting()], [makePosting()]];
  await runBoards(world, { "lever:zeta": [], "ashby:velaria": velaria, "ashby:fiordo": fiordo });
  world.clock.advance(DAY);
  const startedAt = new Date(world.clock.now());
  await runBoards(world, {
    "ashby:velaria": { postings: [], problem: "http_404" },
    "ashby:fiordo": fiordo,
  });

  const list = await sources.list();
  if (!list.ok) throw new Error(list.error.code);
  // Lever's only board has left the company list.
  expect(list.value.ats).toEqual([
    {
      key: "ashby",
      name: "Ashby",
      url: "https://www.ashbyhq.com",
      rel: "nofollow noopener",
      boards: [
        {
          key: "ashby:fiordo",
          name: "fiordo",
          isOn: true,
          openJobs: 2,
          lastRun: { status: "ok", fetched: 2, new: 0, closed: 0, startedAt },
        },
        {
          key: "ashby:velaria",
          name: "velaria",
          isOn: true,
          openJobs: 1,
          lastRun: { status: "failed", fetched: 0, new: 0, closed: 0, startedAt },
        },
      ],
    },
  ]);

  const runs = await admin.sources.list();
  if (!runs.ok) throw new Error(runs.error.code);
  const shown = runs.value.ats.map(({ name, boards }) => [
    name,
    boards.map((board) => [board.name, board.isRemoved, board.runs.map(({ status }) => status)]),
  ]);
  expect(shown, "what happened stays, also for a company taken off the list").toEqual([
    [
      "Ashby",
      [
        ["fiordo", false, ["ok", "ok"]],
        ["velaria", false, ["failed", "ok"]],
      ],
    ],
    ["Lever", [["zeta", true, ["ok"]]]],
  ]);
  expect(runs.value.feeds.filter(({ key }) => key.includes(":"))).toEqual([]);
});

const NOT_FOUND = { ok: false, error: { code: "not_found" } };

test.each(["user", "member"] as const)("a %s can neither see nor switch them", async (role) => {
  const world = testCore(env);
  const key = newSource();
  await runSource(world, key, []);
  const { admin } = world.core.as(await makeActor(world, role));
  expect(await admin.sources.list()).toEqual(NOT_FOUND);
  expect(await admin.sources.setEnabled({ key, isOn: false })).toEqual(NOT_FOUND);
  expect((await ownersList(world)).get(key)).toMatchObject({ isOn: true });
});

test("the next run leaves out a source that is switched off, and its jobs stay in Search", async () => {
  const world = testCore(env);
  const [key, other] = [newSource(), newSource()];
  const posting = makePosting({ companyName: "Switchers", title: "Still listed" });
  await runSource(world, key, [posting]);
  await runSource(world, other, []);
  const { admin } = world.core.as(await makeOwner(world));
  const startRun = async () => {
    const run = await world.core.system().ingest.startRun({
      instanceId: world.ids.new(),
      trigger: "manual",
      sources: [key, other].map((one) => ({ key: one, adapter: one })),
    });
    if (!run.ok) throw new Error(run.error.code);
    await world.core.system().ingest.finishRun(run.value.runId);
    return run.value.sourceKeys.sort();
  };

  expect(await admin.sources.setEnabled({ key, isOn: false })).toMatchObject({ ok: true });
  expect(await startRun()).toEqual([other]);
  expect((await ownersList(world)).get(key)).toMatchObject({ isOn: false, openJobs: 1 });
  expect(await listAllJobs(world, { query: "Switchers" })).toHaveLength(1);

  expect(await admin.sources.setEnabled({ key, isOn: true })).toMatchObject({ ok: true });
  expect(await startRun()).toEqual([key, other].sort());
});

test("a source can be switched off before its first run, and an unknown one can't be", async () => {
  const world = testCore(env);
  const { admin } = world.core.as(await makeOwner(world));
  const before = await ownersList(world);
  expect(before.get("weworkremotely")).toMatchObject({ isOn: true, runs: [] });
  await admin.sources.setEnabled({ key: "weworkremotely", isOn: false });
  expect((await ownersList(world)).get("weworkremotely")).toMatchObject({ isOn: false });
  for (const key of ["nobody", "ashby:nobody"])
    expect(await admin.sources.setEnabled({ key, isOn: false })).toEqual(NOT_FOUND);
});

test("the owner sees how much of today's requests a source has used", async () => {
  const world = testCore(env);
  const { ingest } = world.core.system();
  await runSource(world, "jobicy", []);
  await runBoards(world, { "ashby:counted": [] });
  for (let n = 0; n < 3; n++) await ingest.takeRequest({ sourceKey: "jobicy", perDay: 200 });
  await ingest.takeRequest({ sourceKey: "ashby:counted", perDay: 4 });
  expect((await ownersList(world)).get("jobicy")).toMatchObject({
    requests: { used: 3, perDay: 200 },
  });
  expect((await ownersList(world)).get("ashby:counted")).toMatchObject({
    requests: { used: 1, perDay: 4 },
  });
  world.clock.advance(DAY);
  expect((await ownersList(world)).get("jobicy"), "a new day").toMatchObject({
    requests: { used: 0, perDay: 200 },
  });
});

test("a source without its permission can't be switched on, and no run reads it", async () => {
  const world = testCore(env);
  const { admin } = world.core.as(await makeOwner(world));
  for (const key of ["adzuna", "4dayweek", "remotive"]) {
    expect((await ownersList(world)).get(key)).toMatchObject({
      isOn: false,
      needsPermission: true,
    });
    expect(await admin.sources.setEnabled({ key, isOn: true })).toEqual({
      ok: false,
      error: { code: "needs_permission" },
    });
  }
  // As if its adapter were there, and its row from a time when it was allowed.
  await env.DB.exec("INSERT INTO source (key, adapter, enabled) VALUES ('adzuna', 'adzuna', 1)");
  const other = newSource();
  const run = await world.core.system().ingest.startRun({
    instanceId: world.ids.new(),
    trigger: "manual",
    sources: ["adzuna", "remotive", other].map((key) => ({ key, adapter: key })),
  });
  if (!run.ok) throw new Error(run.error.code);
  await world.core.system().ingest.finishRun(run.value.runId);
  expect(run.value.sourceKeys).toEqual([other]);
  expect((await ownersList(world)).get("adzuna")).toMatchObject({ isOn: false });
  expect((await ownersList(world)).get(other)).toMatchObject({ needsPermission: false });
});

test("a purge asks for the source's name and a fresh sign-in, and only the owner may start one", async () => {
  const world = testCore(env);
  const key = newSource();
  await runSource(world, key, [makePosting()]);
  await runBoards(world, { "lever:porto-vecchio": [] });
  const owner = await makeOwner(world);
  const purge = (input: { key: string; name: string }, actor = owner) =>
    world.core.as(actor).admin.sources.purge(input);
  const refusal = (code: string) => ({ ok: false, error: { code } });
  const isPurging = async (one = key) => (await ownersList(world)).get(one)?.isPurging;

  for (const role of ["user", "member"] as const)
    expect(await purge({ key, name: key }, { ...(await makeActor(world, role)) })).toEqual(
      NOT_FOUND,
    );
  expect(await purge({ key: "nobody", name: "nobody" })).toEqual(NOT_FOUND);
  for (const name of ["", "jobicy", key.slice(0, -1)])
    expect(await purge({ key, name })).toEqual(refusal("wrong_name"));
  const quarterOfAnHour = 15 * 60 * 1000;
  const signedInAt = new Date(world.clock.now() - quarterOfAnHour - 1);
  expect(await purge({ key, name: key }, { ...owner, signedInAt })).toEqual(
    refusal("sign_in_again"),
  );
  expect(await isPurging()).toBe(false);
  expect((await ownersList(world)).get(key), "none of these changed a thing").toMatchObject({
    isOn: true,
    openJobs: 1,
  });

  const justInTime = new Date(world.clock.now() - quarterOfAnHour);
  expect(
    await purge({ key, name: ` ${key.toUpperCase()} ` }, { ...owner, signedInAt: justInTime }),
  ).toMatchObject({ ok: true });
  expect(await isPurging()).toBe(true);
  // A board goes by its company, as the page shows it.
  const board = "lever:porto-vecchio";
  expect(await purge({ key: board, name: board })).toEqual(refusal("wrong_name"));
  expect(await purge({ key: board, name: "Porto-Vecchio" })).toMatchObject({ ok: true });
});

test("a source that is being purged is off, and can't be switched on before that is done", async () => {
  const world = testCore(env);
  const key = newSource();
  await runSource(world, key, []);
  const { admin } = world.core.as(await makeOwner(world));
  await admin.sources.purge({ key, name: key });
  expect((await ownersList(world)).get(key)).toMatchObject({ isOn: false, isPurging: true });
  const switchOn = () => admin.sources.setEnabled({ key, isOn: true });
  expect(await switchOn()).toEqual({ ok: false, error: { code: "purging" } });
  await world.core.system().ingest.purgeSource({ sourceKey: key });
  expect((await ownersList(world)).get(key)).toMatchObject({ isOn: false, isPurging: false });
  expect(await switchOn()).toMatchObject({ ok: true });
});

test("a source whose permission was withdrawn can still be purged, by the name on the page", async () => {
  const world = testCore(env);
  await env.DB.exec("INSERT OR IGNORE INTO source (key, adapter) VALUES ('4dayweek', '4dayweek')");
  const sources = await ownersList(world);
  expect(sources.get("4dayweek")).toMatchObject({ needsPermission: true, isStored: true });
  expect(sources.get("remotive"), "nothing to purge").toMatchObject({ isStored: false });
  const { admin } = world.core.as(await makeOwner(world));
  expect(await admin.sources.purge({ key: "4dayweek", name: "4dayweek.io" })).toMatchObject({
    ok: true,
  });
});
