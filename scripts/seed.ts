/**
 * Fills a database with 300 fictional jobs: `pnpm db:seed --env <local|preview>`. Running it again
 * only moves their dates up to today. Production never gets them.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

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

// The packages are written for a bundler, so their imports have no file extension.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (!specifier.startsWith(".")) throw error;
      return next(`${specifier}.ts`, context);
    }
  },
});
const { buildFixtureCatalog, catalogSql } = await import("../packages/core/src/testing/catalog.ts");
const { createDb } = await import("../packages/db/src/client.ts");

const now = new Date();
now.setUTCMinutes(0, 0, 0);
const catalog = buildFixtureCatalog({ count: 300, seed: 1, now });
// Only its SQL is used, so it needs no database.
const sql = catalogSql(createDb({} as D1Database), catalog);

const folder = mkdtempSync(join(tmpdir(), "jobdash-seed-"));
try {
  const file = join(folder, "seed.sql");
  writeFileSync(file, sql);
  const { status } = spawnSync(
    process.execPath,
    [
      ...["node_modules/wrangler/bin/wrangler.js", "d1", "execute", "DB", ...target],
      ...["--yes", "--file", file],
    ],
    { stdio: "ignore", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } },
  );
  // Wrangler's own message can hold the account's email, and CI logs are public.
  if (status !== 0) throw new Error(`The ${options.env} database refused. Is it migrated?`);
  console.log(`${catalog.length} fictional jobs are in the ${options.env} database`);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
