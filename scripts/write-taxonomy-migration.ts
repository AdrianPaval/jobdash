/**
 * Turns the seed lists into the migration that brings a database up to date with them:
 * `pnpm taxonomy:migrate <what_changed>`. Raise the version in `packages/db/seed/index.ts` first.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import "./bundler-imports.ts";

const { SEED } = await import("../packages/db/seed/index.ts");
const { parseTaxonomy } = await import("../packages/core/src/skills/taxonomy.ts");
const { taxonomySql, versionIn } = await import("../packages/core/src/skills/taxonomy-sql.ts");

const MIGRATIONS = "packages/db/migrations";
const [name] = process.argv.slice(2);
if (!name || !/^[a-z0-9_]+$/.test(name)) {
  console.error("Usage: pnpm taxonomy:migrate <what_changed>");
  process.exit(1);
}
const written = readdirSync(MIGRATIONS)
  .filter((file) => file.endsWith(".sql"))
  .map((file) => versionIn(readFileSync(join(MIGRATIONS, file), "utf8")) ?? 0);
if (SEED.version <= Math.max(0, ...written)) {
  console.error(`Version ${SEED.version} has its migration already. Raise it in the seed first.`);
  process.exit(1);
}
const sql = taxonomySql(parseTaxonomy(SEED), { onet: SEED.onet, now: Date.now() });

const before = new Set(readdirSync(MIGRATIONS));
const { status } = spawnSync(
  "pnpm",
  ["--filter", "@jobdash/db", "exec", "drizzle-kit", "generate", "--custom", "--name", name],
  { stdio: "ignore", shell: process.platform === "win32" },
);
const file = readdirSync(MIGRATIONS).find((one) => one.endsWith(".sql") && !before.has(one));
if (status !== 0 || !file) throw new Error("drizzle-kit made no migration");
writeFileSync(join(MIGRATIONS, file), sql);
console.log(`Wrote ${file}`);
