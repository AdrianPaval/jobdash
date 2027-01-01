/**
 * Fills a database with 300 fictional jobs, a year of closed ones with its market insights, a guest with
 * the demo data and a member without any: `pnpm db:seed --env <local|preview>`. Running it again moves the
 * dates up to today, works out only the days that are missing, and the two accounts start over. Production
 * never gets them.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import "./bundler-imports.ts";

const TARGETS: Record<string, string[]> = {
  local: ["--local", "-c", "apps/web/wrangler.jsonc"],
  preview: ["--remote", "-c", "apps/ingest/wrangler.jsonc", "--env", "preview"],
};
const { values: options } = parseArgs({
  options: { env: { type: "string" }, "persist-to": { type: "string" } },
});
const target = TARGETS[options.env ?? ""];
if (!target) {
  console.error("Usage: pnpm db:seed --env <local|preview>");
  process.exit(1);
}
if (options.env === "local")
  target.push("--persist-to", options["persist-to"] ?? ".wrangler/state");

const { buildFixtureCatalog, buildFixtureHistory, catalogSql } =
  await import("../packages/core/src/testing/catalog.ts");
const { insightsSql } = await import("../packages/core/src/testing/insights-sql.ts");
const { VERSIONS } = await import("../packages/core/src/ingest/aggregate.ts");
const { createDb } = await import("../packages/db/src/client.ts");
const { PEOPLE, peopleSql } = await import("./seed-people.ts");

const now = new Date();
now.setUTCMinutes(0, 0, 0);
const catalog = buildFixtureCatalog({ count: 300, seed: 1, now });
// Only its SQL is used, so it needs no database.
const jobs = catalogSql(createDb({} as D1Database), catalog);
const history = buildFixtureHistory({ count: 2_400, seed: 2, now });
const people = await peopleSql(jobs, now);

const folder = mkdtempSync(join(tmpdir(), "jobdash-seed-"));
try {
  const file = join(folder, "seed.sql");
  const past = catalogSql(createDb({} as D1Database), history);
  const insights = insightsSql(now, completeDays());
  writeFileSync(file, [jobs, past, people, insights].join("\n"));
  // Wrangler's own message can hold the account's email, and CI logs are public.
  if (wrangler("--file", file).status !== 0)
    throw new Error(`The ${options.env} database refused. Is it migrated?`);
  console.log(`${catalog.length} fictional jobs are in the ${options.env} database`);
  console.log(`So are ${PEOPLE.map(({ email }) => email).join(" and ")}, with the tests' password`);
} finally {
  rmSync(folder, { recursive: true, force: true });
}

function wrangler(...args: string[]) {
  return spawnSync(
    process.execPath,
    [
      ...["node_modules/wrangler/bin/wrangler.js", "d1", "execute", "DB", ...(target ?? [])],
      ...["--yes", ...args],
    ],
    { encoding: "utf8", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } },
  );
}

/** The days whose insights are there, worked out as they are now. The whole year is written once, because D1 counts every row. */
function completeDays() {
  const { status, stdout } = wrangler(
    ...[
      "--json",
      "--command",
      `SELECT day FROM market_day WHERE completed_at IS NOT NULL AND metric_versions = '${VERSIONS}'`,
    ],
  );
  if (status !== 0) throw new Error(`The ${options.env} database refused. Is it migrated?`);
  const [answer] = z
    .array(z.object({ results: z.array(z.object({ day: z.string() })) }))
    .parse(JSON.parse(stdout));
  return new Set(answer?.results.map(({ day }) => day));
}
