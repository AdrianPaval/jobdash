/**
 * Times the daily numbers of the market insights on far more jobs than we expect (ADR 0025), and says how
 * much they write and take up: `pnpm bench:insights`. It runs on a new local database in memory, or with
 * `--database-id <id>` on an empty D1 database that was made for this. Not a check in CI: put its figures in
 * the ADR when the SQL of `aggregate` changes.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { parseArgs } from "node:util";
import { getPlatformProxy } from "wrangler";
import "./bundler-imports.ts";

const { createDb } = await import("../packages/db/src/client.ts");
const { STAT_SCOPES } = await import("../packages/db/src/schema/insights.ts");
const { closeDayStatement, openDayStatement, salaryStatements, scopeStatements } =
  await import("../packages/core/src/ingest/aggregate.ts");

/** More than 90 days of today's sources, and research 22's worst case. Each gets the skills of a real job. */
const { values: options } = parseArgs({
  options: {
    "database-id": { type: "string" },
    jobs: { type: "string", multiple: true, default: ["20000", "80000"] },
  },
});
const SIZES = options.jobs.map(Number);
const JOBS_PER_STATEMENT = 2_500;
/** D1 refuses work for a while after too much of it. */
const OVERLOAD_WINDOW_MS = 10_000;
const RUNS = 3;
const DAY = 24 * 60 * 60 * 1000;
const MIGRATIONS = "packages/db/migrations";
const databaseId = options["database-id"];

const folder = mkdtempSync(join(tmpdir(), "jobdash-bench-"));
const configPath = join(folder, "wrangler.json");
writeFileSync(
  configPath,
  JSON.stringify({
    name: "bench",
    compatibility_date: "2026-12-01",
    d1_databases: [
      {
        binding: "DB",
        database_name: "bench",
        database_id: databaseId ?? "bench",
        remote: databaseId !== undefined,
      },
    ],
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
  await DB.batch([
    DB.prepare("insert into source (key, adapter) values ('bench', 'bench')"),
    DB.prepare("insert into company (id, name, name_key, created_at) values (1, 'B', 'b', 0)"),
  ]);
  const { results: listed } = await DB.prepare("pragma table_list").all();
  const isWithoutRowid = listed.find(({ name }) => name === "market_stat")?.wr === 1;
  console.log(databaseId ? "Remote D1." : "Local D1.", { isWithoutRowid });
  const today = new Date().toISOString().slice(0, 10);
  let filled = 0;
  for (const size of SIZES) {
    await fill(DB, Date.parse(today), filled, size);
    filled = size;
    if (databaseId) await setTimeout(OVERLOAD_WINDOW_MS);
    await measure(DB, today);
  }
}

async function measure(DB: D1Database, today: string) {
  const counts = await DB.prepare(
    "select (select count(*) from job) as jobs, (select count(*) from job_skill) as skills",
  ).first();
  console.log(counts);
  const db = createDb(DB);
  const figures = [];
  let refusals = 0;
  await openDayStatement(db, today);
  // Back to back, as the Workflow does. After the first run, each one replaces the rows of the last.
  for (let run = 1; run <= RUNS; run++)
    for (const scope of [...STAT_SCOPES, "salaries"] as const) {
      const [first, ...others] =
        scope === "salaries" ? salaryStatements(db, today) : scopeStatements(db, today, scope);
      if (!first) continue;
      let results;
      try {
        results = await db.batch([first, ...others]);
      } catch (error) {
        if (!isOverload(error)) throw error;
        refusals++;
        await setTimeout(OVERLOAD_WINDOW_MS);
        continue;
      }
      const metas = results.map(({ meta }) => meta);
      const sum = (read: (meta: D1Meta) => number) =>
        metas.reduce((total, meta) => total + read(meta), 0);
      figures.push({
        run,
        scope,
        "batch ms": Math.round(sum(({ duration }) => duration)),
        "slowest statement ms": Math.round(Math.max(...metas.map(({ duration }) => duration))),
        "rows read": sum(({ rows_read }) => rows_read),
        "rows written": sum(({ rows_written }) => rows_written),
      });
    }
  await closeDayStatement(db, today, new Date());
  console.table(figures);
  const rows = await DB.prepare("select count(*) as n from market_stat").first<number>("n");
  console.log(`${rows} rows a day, ${(rows ?? 0) * 365} a year. D1 refused ${refusals} batches.`);
}

function isOverload(error: unknown) {
  return String(error).includes("overloaded");
}

/** Tries again when D1 has had too much. A batch that it refused has written nothing. */
async function write(DB: D1Database, sql: string[], triesLeft = 8): Promise<void> {
  try {
    await DB.batch(sql.map((statement) => DB.prepare(statement)));
  } catch (error) {
    if (triesLeft === 0 || !isOverload(error)) throw error;
    await setTimeout(OVERLOAD_WINDOW_MS);
    await write(DB, sql, triesLeft - 1);
  }
}

/** Made-up jobs over 90 days, made in the database itself because sending them would take far longer. */
async function fill(DB: D1Database, today: number, start: number, end: number) {
  for (let from = start; from < end; from += JOBS_PER_STATEMENT) {
    const numbers = `with recursive n(i) as (select ${from} union all select i + 1 from n where i + 1 < ${Math.min(from + JOBS_PER_STATEMENT, end)})`;
    // Every tenth is the same opening in another city, and another tenth has no role.
    const jobs = `insert into job (id, requisition_key, company_id, title, work_mode, posted_at,
        is_remote, italy_eligible, first_seen_at, last_seen_at, updated_at, role_id, skills_status)
      ${numbers}
      select i + 1, 'r' || (i - (i % 10 = 9)), 1, 't', 'remote', 0,
        i % 7 <> 0, i % 3 = 0, ${today} - (i % 90) * ${DAY}, 0, 0,
        case when i % 10 = 3 then null else (select id from role where id = 1 + ((i - (i % 10 = 9)) * 31) % 54) end,
        case when i % 2 then 'done' else 'dictionary' end
      from n`;
    // Twenty draws for each job, of which about sixteen differ. The first skills come up far more often.
    const skills = `insert or ignore into job_skill (job_id, skill_id, importance, method, mention, weight)
      ${numbers}, draw(k) as (select 0 union all select k + 1 from draw where k < 19),
      drawn as (select i, k, abs((i * 7919 + k * 104729) * 2654435761 % 1000) / 1000.0 as x from n cross join draw)
      select i + 1, 1 + cast(x * x * 600 as integer),
        case (i + k) % 3 when 0 then 'required' when 1 then 'preferred' else 'unspecified' end, 'dict', 'x', 1
      from drawn`;
    // Every seventh is in Italy, and half of them say what they pay.
    const postings = `insert into posting (id, source_key, source_id, job_id, company_id, title, category, url,
        apply_url, content_hash, has_full_description, work_mode, country, is_backlog, first_seen_at,
        last_seen_at, last_seen_run_id, updated_at, salary_annual_eur_min, salary_annual_eur_max)
      ${numbers}
      select i + 1, 'bench', 's' || i, i + 1, 1, 't', 'software', 'u', 'u', 'h', 1, 'remote',
        case when i % 7 = 0 then 'IT' end, 0, 0, 0, 0, 0,
        case when i % 2 = 0 then 20000 + (i * 7919) % 90000 end,
        case when i % 2 = 0 then 30000 + (i * 7919) % 90000 end
      from n`;
    const shown = `update job set representative_posting_id = id where id > ${from} and id <= ${from + JOBS_PER_STATEMENT}`;
    await write(DB, [jobs, skills, postings, shown]);
  }
}
