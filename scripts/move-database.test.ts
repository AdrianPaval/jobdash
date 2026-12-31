import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import {
  buildFixtureCatalog,
  catalogSql,
  sequentialIds,
  steppingClock,
  useEverything,
} from "../packages/core/src/testing/index";
import { hashPassword } from "better-auth/crypto";
import { afterAll, beforeAll, expect, test } from "vitest";
import { getPlatformProxy, unstable_readConfig } from "wrangler";
import { getSignInState } from "../apps/web/src/server/auth/sign-in-state";
import { browser, startAuth, type TestAuth } from "../apps/web/src/server/auth/testing/test-auth";
import { addUser, PASSWORD, signIn } from "../apps/web/src/server/auth/testing/users";
import { runScript } from "./testing/run-script";

const EMAIL = "someone@example.com";
/** Whatever could end a text or a statement too early, or come back changed. */
const AWKWARD = `it's "quoted"; BEGIN\r\n\tnull -- não 日本 👩‍💻 \\n END; ${"x".repeat(45_000)}`;

const folder = mkdtempSync(join(tmpdir(), "jobdash-move-test-"));
const config = join(folder, "wrangler.json");
let app: TestAuth;
let fresh: D1Database;
let stopFresh: () => Promise<void>;
beforeAll(async () => {
  app = await startAuth(folder);
  // The same database as the app's, and an empty one with the same migrations.
  const [old] = unstable_readConfig({ config: "apps/web/wrangler.jsonc" }).d1_databases;
  const migrations_dir = resolve("packages/db/migrations");
  const databases = [
    { binding: "OLD", database_name: "old", database_id: old?.database_id, migrations_dir },
    { binding: "NEW", database_name: "new", database_id: "new-id", migrations_dir },
  ];
  writeFileSync(config, JSON.stringify({ name: "move", d1_databases: databases }));
  const { status } = spawnSync(
    process.execPath,
    [
      ...["node_modules/wrangler/bin/wrangler.js", "d1", "migrations", "apply", "new", "--local"],
      ...["-c", config, "--persist-to", folder],
    ],
    { stdio: "ignore", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" } },
  );
  expect(status).toBe(0);
  const proxy = await getPlatformProxy<{ NEW: D1Database }>({
    configPath: config,
    persist: { path: `${folder}/v3` },
  });
  fresh = proxy.env.NEW;
  stopFresh = () => proxy.dispose();
  // `startAuth` applies the migrations without writing down which.
  const made = await fresh
    .prepare("SELECT sql FROM sqlite_master WHERE name = 'd1_migrations'")
    .first<string>("sql");
  await app.DB.prepare(made ?? "").run();
  const { results } = await fresh.prepare("SELECT name FROM d1_migrations ORDER BY id").all();
  await app.DB.batch(
    results.map(({ name }) =>
      app.DB.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(name),
    ),
  );
});
afterAll(async () => {
  await stopFresh();
  await app.stop();
  rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
});

/** Runs the real command on the two local databases. */
const move = (step: string, ...names: string[]) =>
  runScript("move-database.ts", [step, ...names, "--config", config, "--persist-to", folder]);
const FROM = ["--from", "old"];
const BOTH = [...FROM, "--to", "new"];

test("everything arrives, nothing is written in between, and there is a way back", async () => {
  const now = new Date();
  const catalog = buildFixtureCatalog({ count: 300, seed: 1, now });
  await app.DB.exec(catalogSql(app.deps.db, catalog));
  const id = await addUser(app, await hashPassword(PASSWORD), EMAIL);
  const visitor = browser(app);
  expect((await signIn(visitor, EMAIL)).status).toBe(200);
  const signedIn = async () => getSignInState(app.auth, visitor.headers());
  const state = await signedIn();
  if (state.status !== "signed-in") throw new Error("Not signed in");
  await useEverything(
    { ...app.deps, clock: steppingClock(now), ids: sequentialIds(), core: app.core },
    state.actor,
  );
  const [first, second] = catalog;
  // A CV that was made from another one.
  await app.DB.exec(
    "UPDATE cv SET cloned_from_cv_id = (SELECT max(id) FROM cv) WHERE id = (SELECT min(id) FROM cv)",
  );
  await app.DB.batch([
    app.DB.prepare("UPDATE posting_description SET text_plain = ? WHERE posting_id = ?").bind(
      AWKWARD,
      first?.posting.id,
    ),
    app.DB.prepare("UPDATE job SET skill_weight_total = ? WHERE id = ?").bind(
      0.1 + 0.2,
      first?.job.id,
    ),
    // The last id of a deleted row must not be given out again.
    app.DB.prepare(
      "INSERT INTO ingest_run (id, trigger, status, started_at) VALUES (7000, 'manual', 'ok', 1)",
    ),
    app.DB.prepare("DELETE FROM ingest_run WHERE id = 7000"),
    // The one table without a rowid.
    app.DB.prepare(
      `INSERT INTO market_stat (metric, scope, day, skill_id, value, sample_size, version)
       VALUES ('skill_share', 'remote', '2026-12-27', 2, 0.25, 40, 1), ('pool_size', 'remote', '2026-12-27', 0, 40, 40, 1)`,
    ),
  ]);

  const early = await move("copy", ...BOTH);
  expect(early.code).toBe(1);
  expect(early.output).toContain("isn't frozen");

  await app.DB.exec(
    "INSERT INTO ingest_run (id, trigger, status, started_at) VALUES (1, 'cron', 'running', 1)",
  );
  expect((await move("freeze", ...FROM)).output).toContain("An ingest run is going on");
  await app.DB.exec("UPDATE ingest_run SET status = 'ok'");
  const frozen = await move("freeze", ...FROM);
  expect(frozen.code, frozen.output).toBe(0);

  await expect(app.DB.exec("DELETE FROM user")).rejects.toThrow("This database is being moved");
  await expect(app.DB.exec("UPDATE job SET title = 'x'")).rejects.toThrow("being moved");
  expect((await signedIn()).status, "whoever is signed in can still read").toBe("signed-in");
  expect((await signIn(browser(app), EMAIL)).status).not.toBe(200);

  const copied = await move("copy", ...BOTH);
  expect(copied.code, copied.output).toBe(0);
  const compared = await move("compare", ...BOTH);
  expect(compared.code, compared.output).toBe(0);
  expect(compared.output).toContain("same      job: 300 rows, 300 in the new one");
  for (const { output } of [frozen, copied, compared]) expect(output).not.toContain(EMAIL);

  // Read here too, so that the script isn't the only one to say so.
  const read = (DB: D1Database, sql: string) =>
    DB.prepare(sql)
      .all()
      .then(({ results }) => results);
  const texts = `SELECT text_plain FROM posting_description WHERE posting_id = ${first?.posting.id}`;
  expect(await read(fresh, texts)).toEqual([{ text_plain: AWKWARD }]);
  const weight = `SELECT skill_weight_total AS w FROM job WHERE id = ${first?.job.id}`;
  expect(await read(fresh, weight)).toEqual([{ w: 0.1 + 0.2 }]);
  const stats = "SELECT metric, value FROM market_stat ORDER BY metric";
  expect(await read(fresh, stats)).toEqual([
    { metric: "pool_size", value: 40 },
    { metric: "skill_share", value: 0.25 },
  ]);
  expect(await read(fresh, "SELECT id FROM user")).toContainEqual({ id });
  expect(await read(fresh, "SELECT count(*) AS n FROM session")).toEqual([{ n: 1 }]);
  await fresh.exec(
    "INSERT INTO ingest_run (trigger, status, started_at) VALUES ('manual', 'ok', 1)",
  );
  expect(await read(fresh, "SELECT max(id) AS id FROM ingest_run")).toEqual([{ id: 7001 }]);
  await fresh.exec("DELETE FROM ingest_run WHERE id = 7001");
  await fresh.exec("UPDATE sqlite_sequence SET seq = 7000 WHERE name = 'ingest_run'");
  const engineers = "SELECT count(*) AS n FROM job_fts WHERE job_fts MATCH 'engineer kubernetes'";
  expect(await read(fresh, engineers)).toEqual(await read(app.DB, engineers));
  expect(await read(fresh, engineers)).not.toEqual([{ n: 0 }]);

  // As long as before, so only the contents tell.
  await fresh.exec(
    `UPDATE user SET name = 'Tset' WHERE id = '${id}'; DELETE FROM job_fts WHERE rowid = ${second?.job.id}`,
  );
  const spoilt = await move("compare", ...BOTH);
  expect(spoilt.code).toBe(1);
  expect(spoilt.output.match(/DIFFERENT \w+/g)).toEqual(["DIFFERENT user", "DIFFERENT job_fts"]);

  const back = await move("unfreeze", ...FROM);
  expect(back.code, back.output).toBe(0);
  // A rehearsal doesn't freeze the old one, and a second copy never replaces what is there.
  const again = await move("copy", ...BOTH, "--rehearsal");
  expect(again.code).toBe(1);
  expect(again.output).toContain("already has users");
  expect((await signIn(browser(app), EMAIL)).status).toBe(200);
}, 300_000); // about 20 starts of Wrangler

for (const args of [[], ["copy", "--from", "old"], ["freeze"], ["drop", "--from", "old"]])
  test(`refuses to guess from "${args.join(" ")}"`, async () => {
    const { code, output } = await runScript("move-database.ts", args);
    expect(code).toBe(1);
    expect(output).toContain("Usage: node scripts/move-database.ts");
  });
