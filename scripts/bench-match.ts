/**
 * Times Search in order of match on 20,000 made-up jobs (ADR 0020): `pnpm bench:match`. It runs on a
 * new local database in memory, or with `--database-id <id>` on an empty D1 database that was made for
 * this. Not a check in CI: put its figures in the ADR when the SQL of the match changes.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { parseArgs } from "node:util";
import { getPlatformProxy } from "wrangler";
import "./bundler-imports.ts";

const { SEED } = await import("../packages/db/seed/index.ts");
const { buildFixtureCatalog, catalogSql, EVERY_JOB, makeActor, makeCv, testCore } =
  await import("../packages/core/src/testing/index.ts");
const { parseTaxonomy } = await import("../packages/core/src/skills/taxonomy.ts");

const JOBS = 20_000;
const RUNS = 7;
const LINES_PER_CALL = 1_000;
/** D1 refuses work for a while after too much of it. */
const OVERLOAD_WINDOW_MS = 10_000;
const MIGRATIONS = "packages/db/migrations";
const QUERIES = ["", "developer", "frontend", "security analyst"];
const CV_SIZES = [40, 120];

const { values: options } = parseArgs({ options: { "database-id": { type: "string" } } });
const databaseId = options["database-id"];

const folder = mkdtempSync(join(tmpdir(), "jobdash-bench-"));
const configPath = join(folder, "wrangler.json");
const database = {
  binding: "DB",
  database_name: "bench",
  database_id: databaseId ?? "bench",
  remote: databaseId !== undefined,
};
writeFileSync(
  configPath,
  JSON.stringify({
    name: "bench",
    compatibility_date: "2026-12-01",
    d1_databases: [database],
  }),
);
const proxy = await getPlatformProxy<{ DB: D1Database }>({ configPath, persist: false });
try {
  await bench(proxy.env.DB);
} finally {
  await proxy.dispose();
  rmSync(folder, { recursive: true, force: true });
}

async function bench(DB: D1Database) {
  const used = await DB.prepare("select count(*) as n from sqlite_master where name = 'job'").first(
    "n",
  );
  if (used !== 0) throw new Error("This database isn't empty. The bench only fills a new one.");
  for (const file of readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    const sql = readFileSync(join(MIGRATIONS, file), "utf8").split("--> statement-breakpoint");
    await DB.batch(sql.map((statement) => DB.prepare(statement)));
  }

  /** What D1 says of the statements since it was last emptied. */
  const metas: D1Meta[] = [];
  const measured = new Proxy(DB, {
    get(target, key) {
      if (key === "batch")
        return async (statements: D1PreparedStatement[]) => {
          const results = await target.batch(statements);
          metas.push(...results.map(({ meta }) => meta));
          return results;
        };
      const value: unknown = Reflect.get(target, key);
      return typeof value === "function" ? (value.bind(target) as unknown) : value;
    },
  });
  const world = testCore({ DB: measured, FILES: {} as R2Bucket });

  // The search reads no descriptions, and they are most of the catalog.
  const catalog = buildFixtureCatalog({ count: JOBS, seed: 1, now: new Date() }).map((row) => ({
    ...row,
    description: { ...row.description, htmlSanitized: "", textPlain: "" },
  }));
  const lines = catalogSql(world.db, catalog).split("\n");
  // Wrangler's proxy is slow per call and not per statement.
  for (let at = 0; at < lines.length; at += LINES_PER_CALL)
    await fill(DB, lines.slice(at, at + LINES_PER_CALL).join("\n"));
  if (databaseId) await setTimeout(OVERLOAD_WINDOW_MS);
  const skillRows = catalog.reduce((sum, { skills }) => sum + skills.length, 0);
  console.log(`${JOBS} open jobs with ${skillRows} skills, ${databaseId ? "remote" : "local"} D1`);

  const uses = new Map(parseTaxonomy(SEED).skills.map(({ slug }) => [slug, 0]));
  for (const slug of catalog.flatMap(({ skills }) => skills))
    uses.set(slug, (uses.get(slug) ?? 0) + 1);
  // The most used skills first: they match the most rows.
  const slugs = [...uses].sort(([, a], [, b]) => b - a).map(([slug]) => slug);

  const figures = [];
  for (const size of CV_SIZES) {
    const actor = await makeActor(world);
    await makeCv(world, actor, { skills: slugs.slice(0, size) });
    for (const query of QUERIES) {
      const runs = [];
      let hits = 0;
      for (let run = 0; run < RUNS; run++) {
        metas.length = 0;
        const search = { ...EVERY_JOB, query, sort: "match", direction: "desc" } as const;
        const list = await world.core.as(actor).jobs.search(search);
        if (!list.ok) throw new Error(list.error.code);
        hits = list.value.total;
        runs.push({
          sql: metas.reduce((sum, { duration }) => sum + duration, 0),
          rowsRead: metas.reduce((sum, meta) => sum + meta.rows_read, 0),
        });
      }
      figures.push({
        "CV skills": size,
        search: query || "none",
        hits,
        rows_read: runs[0]?.rowsRead,
        "SQL ms": median(runs.map(({ sql }) => sql)),
      });
    }
  }
  console.table(figures);
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.floor(sorted.length / 2)] ?? 0);
}

/** Tries again when D1 has had too much. Writing a part of the catalog twice changes nothing. */
async function fill(DB: D1Database, sql: string, triesLeft = 5): Promise<void> {
  try {
    await DB.exec(sql);
  } catch (error) {
    if (triesLeft === 0 || !String(error).includes("overloaded")) throw error;
    await setTimeout(OVERLOAD_WINDOW_MS);
    await fill(DB, sql, triesLeft - 1);
  }
}
