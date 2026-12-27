import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import {
  buildFixtureCatalog,
  catalogStatements,
  listAllJobs,
  makeActor,
  testCore,
} from "../testing/index";

const NOW = new Date("2026-06-15T10:00:00Z");

test("pages of 25 hold every job once, newest first, also when many share a date", async () => {
  const world = testCore(env, { now: NOW });
  const catalog = buildFixtureCatalog({ count: 60, seed: 1, now: NOW }).map((row) => ({
    ...row,
    job: { ...row.job, postedAt: NOW },
  }));
  await world.db.batch(catalogStatements(world.db, catalog));
  const { jobs } = world.core.as(await makeActor(world));
  const page = async (n: number) => {
    const list = await jobs.list({ page: n });
    if (!list.ok) throw new Error(list.error.code);
    const { total, pages, from, to } = list.value;
    return { total, pages, from, to, rows: list.value.jobs.length };
  };
  expect(await page(1)).toEqual({ total: 60, pages: 3, from: 1, to: 25, rows: 25 });
  expect(await page(3)).toEqual({ total: 60, pages: 3, from: 51, to: 60, rows: 10 });
  expect(await page(4), "after the last page").toMatchObject({ pages: 3, rows: 0 });

  const ids = (await listAllJobs(world)).map(({ id }) => id);
  expect(new Set(ids).size).toBe(60);
  expect(ids).toEqual([...ids].sort((a, b) => b - a));
});
