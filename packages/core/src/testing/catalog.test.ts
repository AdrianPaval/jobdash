import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { buildFixtureCatalog, catalogStatements, listAllJobs, testCore } from "./index";

const NOW = new Date("2026-06-15T10:00:00Z");

test("the catalog fills the job list, and writing it again changes nothing", async () => {
  const world = testCore(env, { now: NOW });
  const write = () =>
    world.db.batch(
      catalogStatements(world.db, buildFixtureCatalog({ count: 300, seed: 1, now: NOW })),
    );
  await write();
  const jobs = await listAllJobs(world);
  expect(jobs).toHaveLength(300);
  await write();
  expect(await listAllJobs(world)).toEqual(jobs);

  const times = jobs.map(({ postedAt }) => postedAt.getTime());
  expect(times, "newest first").toEqual([...times].sort((a, b) => b - a));
  expect(Math.max(...times)).toBeLessThanOrEqual(NOW.getTime());
  expect(new Set(jobs.map(({ workMode }) => workMode)).size, "every kind of place").toBe(4);
  for (const { attribution, applyUrl } of jobs)
    expect([new URL(attribution.url).host, new URL(applyUrl).host]).toEqual([
      "jobicy.example",
      "jobicy.example",
    ]);
});

test("the same seed gives the same catalog, another one doesn't", () => {
  const build = (seed: number) => buildFixtureCatalog({ count: 20, seed, now: NOW });
  expect(build(1)).toEqual(build(1));
  expect(build(1)).not.toEqual(build(2));
});
