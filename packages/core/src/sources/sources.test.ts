import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { makeActor, makePosting, newSource, runSource, testCore } from "../testing/index";

const DAY = 24 * 60 * 60 * 1000;

test("each source has its credit, its last run and how many of its jobs are open", async () => {
  const world = testCore(env);
  const { sources } = world.core.as(await makeActor(world));
  const list = async () => {
    const found = await sources.list();
    if (!found.ok) throw new Error(found.error.code);
    return new Map(found.value.map((source) => [source.key, source]));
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
  expect([...after.keys()].sort()).toEqual(["jobicy", "remoteok", "weworkremotely"]);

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

  const found = await world.core.as(await makeActor(world, "admin")).sources.runs();
  if (!found.ok) throw new Error(found.error.code);
  const runsOf = (key: string) => found.value.find((source) => source.key === key)?.runs ?? [];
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

test.each(["user", "member"] as const)("a %s doesn't see the runs", async (role) => {
  const world = testCore(env);
  const { sources } = world.core.as(await makeActor(world, role));
  expect(await sources.runs()).toEqual({ ok: false, error: { code: "not_found" } });
});
