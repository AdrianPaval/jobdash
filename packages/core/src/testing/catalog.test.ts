import { env } from "cloudflare:workers";
import { SEED } from "@jobdash/db/seed";
import { expect, test } from "vitest";
import { parseTaxonomy } from "../skills/taxonomy";
import {
  buildFixtureCatalog,
  catalogStatements,
  extractAllSkills,
  listAllJobs,
  testCore,
} from "./index";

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

  const counts = jobs.map(({ skills }) => skills.length);
  expect(Math.min(...counts), "some jobs name no skill").toBe(0);
  expect(Math.max(...counts), "and some more than a row shows").toBeGreaterThan(8);
  // The dictionary step has nothing left to do, so a run doesn't replace them.
  expect(await extractAllSkills(world)).toBe(0);
});

test("the catalog names only skills and roles of the curated lists", () => {
  const { skills, roles } = parseTaxonomy(SEED);
  const catalog = buildFixtureCatalog({ count: 300, seed: 1, now: NOW });
  const known = (entries: { slug: string }[]) => entries.map(({ slug }) => slug);
  expect(known(skills)).toEqual(expect.arrayContaining(catalog.flatMap((row) => row.skills)));
  expect(known(roles)).toEqual(expect.arrayContaining(catalog.map((row) => row.role)));
});

test("the same seed gives the same catalog, another one doesn't", () => {
  const build = (seed: number) => buildFixtureCatalog({ count: 20, seed, now: NOW });
  expect(build(1)).toEqual(build(1));
  expect(build(1)).not.toEqual(build(2));
});
