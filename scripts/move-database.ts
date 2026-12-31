/**
 * Moves the data of one D1 database into another that has the same migrations and no users yet
 * (ADR 0003): `node scripts/move-database.ts <step> --from <old> --to <new>`. In this order:
 *
 * - `freeze`: from now on the old database refuses every write. Reading still works.
 * - `copy`: writes the rows of the old one into the new one, and builds the search index there.
 * - `compare`: reads both again, and exits 1 if anything differs.
 * - `unfreeze`: the way back. The old database takes writes again.
 *
 * `copy --rehearsal` reads a database that isn't frozen, to try this on a throwaway one.
 *
 * It prints names of tables and numbers of rows, never what is in them. With `--persist-to <folder>` it
 * works on local databases, which `--config` has to list.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buffer } from "node:stream/consumers";
import { parseArgs } from "node:util";
import { z } from "zod";
import "./bundler-imports.ts";

const { repairIndex } = await import("../packages/core/src/jobs/search-index.ts");
const { createDb } = await import("../packages/db/src/client.ts");

const STEPS = ["freeze", "copy", "compare", "unfreeze"] as const;
/** The search index can't be copied as a table, so it is built again from the jobs. */
const INDEX = "job_fts";
/** The new database has its own, written by `wrangler d1 migrations apply`. */
const MIGRATIONS = "d1_migrations";
const SEQUENCES = "sqlite_sequence";
const FREEZE = "move_freeze_";
/** An answer may hold 50 MB. Escaping as JSON can make it larger than what is counted here. */
const PAGE_BYTES = 12_000_000;
/** A statement may hold 100,000 bytes. */
const STATEMENT_BYTES = 90_000;

class Refused extends Error {}
function stop(message: string): never {
  throw new Refused(message);
}

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    from: { type: "string" },
    to: { type: "string" },
    config: { type: "string", default: "apps/web/wrangler.jsonc" },
    "persist-to": { type: "string" },
    rehearsal: { type: "boolean", default: false },
  },
});
const persistTo = options["persist-to"];

/** Holds every row for a moment, so it is always deleted. */
const folder = mkdtempSync(join(tmpdir(), "jobdash-move-"));
process.on("exit", () => {
  rmSync(folder, { recursive: true, force: true });
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));

const resultSchema = z.array(
  z.object({ results: z.array(z.record(z.string(), z.unknown())).optional() }),
);
type Row = Record<string, unknown>;

/** Wrangler's own message can hold the account's email or a row, so only what is known to be safe. */
const SAFE_REASONS =
  /SQLITE_[A-Z_]+|\b[A-Z ]{3,20} constraint failed(: \w+\.\w+)?|statement too long|string or blob too big|too many \w+|no such \w+|not authorized|out of memory|time(d )?out|fetch failed|\[code: \d+\]|exceeded \w+/gi;
const reasonIn = (message: string) =>
  [...new Set(message.match(SAFE_REASONS) ?? [])].join(", ") || "no known reason";

/** Runs `wrangler d1 execute` and returns the rows of each statement. */
async function execute(database: string, ...args: string[]): Promise<Row[][]> {
  const child = spawn(
    process.execPath,
    [
      ...["node_modules/wrangler/bin/wrangler.js", "d1", "execute", database],
      ...(persistTo ? ["--local", "--persist-to", persistTo] : ["--remote"]),
      ...["-c", options.config, "--json", ...args],
    ],
    {
      stdio: ["ignore", "pipe", "pipe"],
      // Wrangler keeps a log of what it prints, which here is the data.
      env: { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_LOG_PATH: folder },
    },
  );
  const [output, errors, status] = await Promise.all([
    buffer(child.stdout),
    buffer(child.stderr),
    new Promise<number | null>((done) => child.on("close", done)),
  ]);
  if (status !== 0)
    stop(`${database} refused (${reasonIn(`${output}${errors}`)}). Nothing more was done.`);
  const stdout = output.toString("utf8");
  return resultSchema
    .parse(JSON.parse(stdout.slice(stdout.indexOf("["))))
    .map(({ results }) => results ?? []);
}
const query = (database: string, ...statements: string[]) =>
  execute(database, "--command", statements.join("; "));
/** All of it or none of it. Through a file: a command line is short and other programs can read it. */
async function write(database: string, statements: string[]) {
  const file = join(folder, "write.sql");
  writeFileSync(file, statements.map((statement) => `${statement};\n`).join(""), { mode: 0o600 });
  await execute(database, "--yes", "--file", file);
  rmSync(file);
}

const name = (value: string) => `"${value.replaceAll('"', '""')}"`;
const number = z.number().catch(0);

/** Leaves out the tables of SQLite and of Cloudflare, which D1 lets nobody look into. */
const oursIn = (column: string) =>
  `${column} NOT LIKE '\\_cf%' ESCAPE '\\' AND ${column} NOT LIKE 'sqlite\\_%' ESCAPE '\\'`;

/** A column that holds the id of a row of `parent`. */
const keySchema = z.object({
  table: z.string(),
  column: z.string(),
  parent: z.string(),
  isRequired: z.number().transform((value) => value === 1),
});

/** What a step has to know before it does anything. In one go, because each call takes seconds. */
async function inspect(database: string) {
  const [
    objects = [],
    migrations = [],
    columns = [],
    triggers = [],
    runs,
    users,
    sequences = [],
    keys = [],
  ] = await query(
    database,
    `SELECT type, name, sql FROM sqlite_master WHERE ${oursIn("name")} AND name NOT LIKE '${FREEZE}%' ORDER BY type, name`,
    `SELECT name FROM ${MIGRATIONS} ORDER BY id`,
    `SELECT m.name AS "table", c.name AS "column" FROM sqlite_master m JOIN pragma_table_info(m.name) c
       WHERE m.type = 'table' AND ${oursIn("m.name")} ORDER BY m.name, c.cid`,
    `SELECT name FROM sqlite_master WHERE type = 'trigger' AND name LIKE '${FREEZE}%'`,
    "SELECT 1 FROM ingest_run WHERE status = 'running' LIMIT 1",
    "SELECT 1 FROM user LIMIT 1",
    // The next ids: without them, a new row could get the id of a deleted one.
    `SELECT quote(name) AS name, seq FROM ${SEQUENCES} WHERE name <> '${MIGRATIONS}' ORDER BY name`,
    `SELECT m.name AS "table", k."from" AS "column", k."table" AS parent, c."notnull" AS "isRequired"
       FROM sqlite_master m JOIN pragma_foreign_key_list(m.name) k
       JOIN pragma_table_info(m.name) c ON c.name = k."from" WHERE m.type = 'table' AND ${oursIn("m.name")}`,
  );
  const columnsOf = new Map<string, string[]>();
  for (const { table, column } of columns)
    columnsOf.set(String(table), [...(columnsOf.get(String(table)) ?? []), String(column)]);
  const isCopied = (table: string) => table !== MIGRATIONS && !table.startsWith(INDEX);
  const hasNoRowid = objects.filter(({ sql }) => /WITHOUT ROWID\s*$/i.test(String(sql)));
  return {
    tables: [...columnsOf.keys()].filter(isCopied),
    withoutRowid: new Set(hasNoRowid.map((table) => String(table.name))),
    columnsOf,
    schema: JSON.stringify([objects, migrations]),
    triggers: triggers.map((trigger) => String(trigger.name)),
    isRunning: runs?.length !== 0,
    hasUsers: users?.length !== 0,
    keys: z.array(keySchema).parse(keys),
    sequences: sequences.map((row) => `(${String(row.name)}, ${String(row.seq)})`),
  };
}
type Key = z.infer<typeof keySchema>;
type State = Awaited<ReturnType<typeof inspect>>;

type Table = {
  table: string;
  columns: string[];
  /** What its pages are read in order of: every column, where there is no `rowid`. */
  order: string;
  count: number;
  widest: number;
  bytes: string;
};

/** How many rows each table has and how many bytes each of its columns holds, counted by the database. */
async function measure(database: string, { columnsOf, withoutRowid }: State, tables: string[]) {
  const measured = await query(
    database,
    ...tables.flatMap((table) => {
      const each = (make: (column: string) => string) =>
        (columnsOf.get(table) ?? [])
          .map((column, c) => `${make(name(column))} AS c${c}`)
          .join(", ");
      return [
        `SELECT count(*) AS n FROM ${name(table)}`,
        `SELECT ${each((column) => `max(length(CAST(quote(${column}) AS BLOB)))`)} FROM ${name(table)}`,
        `SELECT ${each((column) => `sum(length(CAST(${column} AS BLOB)))`)} FROM ${name(table)}`,
      ];
    }),
  );
  return tables.map((table, n): Table => {
    const [counted, widths, bytes] = measured.slice(n * 3, n * 3 + 3);
    return {
      table,
      columns: columnsOf.get(table) ?? [],
      order: withoutRowid.has(table)
        ? (columnsOf.get(table) ?? []).map((column) => name(column)).join(", ")
        : "rowid",
      count: number.parse(counted?.[0]?.n),
      widest: Object.values(widths?.[0] ?? {}).reduce<number>((sum, w) => sum + number.parse(w), 0),
      bytes: JSON.stringify(bytes),
    };
  });
}

/**
 * The rows of each table, with their values as SQL, written by SQLite itself: a number or a text comes back exactly
 * as it was. Starting Wrangler takes longer than reading, so it reads as many pages at once as fit.
 */
async function readRows(database: string, tables: Table[]): Promise<string[][][]> {
  const pages = tables.flatMap(({ table, columns, order, count, widest }, n) => {
    // Room for the names of the columns too, which the answer repeats in each row.
    const width = widest + columns.length * 10;
    const limit = Math.max(1, Math.floor(PAGE_BYTES / width));
    const values = columns.map((column, c) => `quote(${name(column)}) AS c${c}`).join(", ");
    return Array.from({ length: Math.ceil(count / limit) }, (_, page) => ({
      n,
      bytes: width * Math.min(limit, count - page * limit),
      // Nothing is written meanwhile, so a page starts where the one before it ended.
      sql: `SELECT ${values} FROM ${name(table)} ORDER BY ${order} LIMIT ${limit} OFFSET ${page * limit}`,
    }));
  });
  const calls: (typeof pages)[] = [];
  let room = 0;
  for (const page of pages) {
    if (page.bytes > room || calls.length === 0) {
      calls.push([]);
      room = PAGE_BYTES;
    }
    calls.at(-1)?.push(page);
    room -= page.bytes;
  }
  const rows = tables.map((): string[][] => []);
  for (const call of calls) {
    const answers = await query(database, ...call.map((page) => page.sql));
    for (const [i, { n }] of call.entries())
      for (const row of answers[i] ?? []) rows[n]?.push(Object.values(row).map(String));
  }
  for (const [n, { table, count }] of tables.entries())
    if (rows[n]?.length !== count) stop(`${table} changed while it was read. Is it frozen?`);
  return rows;
}

const inBrackets = (values: (string | undefined)[]) => `(${values.join(", ")})`;

/** As few statements as fit, because each one has to be read by the database. */
function inGroups(table: string, start: string, rows: string[], end = ""): string[] {
  const statements: string[] = [];
  const length = Buffer.byteLength(start + end);
  let group: string[] = [];
  let size = length;
  const flush = () => {
    if (group.length > 0) statements.push(start + group.join(", ") + end);
    [group, size] = [[], length];
  };
  for (const row of rows) {
    const bytes = Buffer.byteLength(row) + 2;
    if (size + bytes > STATEMENT_BYTES) flush();
    if (size + bytes > 100_000) stop(`${table} has a row that is too large for one statement.`);
    group.push(row);
    size += bytes;
  }
  flush();
  return statements;
}

/**
 * The tables with parents first, because D1 checks each reference at once in a large file: it splits
 * one into several transactions, which `defer_foreign_keys` doesn't outlive. Tables that point at each
 * other, or at themselves, get some of their references `later`.
 */
function inOrder(tables: string[], keys: Key[]) {
  const ordered: string[] = [];
  const later: Key[] = [];
  /** Whether a row of `table` needs, through any number of others, one of `target`. */
  const needs = (table: string, target: string, seen = new Set<string>()): boolean =>
    table === target ||
    (!seen.has(table) &&
      keys.some((key) => key.table === table && needs(key.parent, target, seen.add(table))));
  while (ordered.length < tables.length) {
    const waiting = tables
      .filter((table) => !ordered.includes(table))
      .map((table) => ({
        table,
        missing: keys.filter((key) => key.table === table && !ordered.includes(key.parent)),
      }));
    const next =
      waiting.find(({ missing }) => missing.length === 0) ??
      waiting.find(({ missing }) =>
        missing.every((key) => !key.isRequired && needs(key.parent, key.table)),
      ) ??
      stop("No order of the tables keeps every reference right.");
    ordered.push(next.table);
    later.push(...next.missing);
  }
  return { ordered, later };
}

/** SQL that writes the rows of one table, and what is left for when every table has its rows. */
function rowStatements({ table, columns }: Table, rows: string[][], later: Key[]) {
  const postponed = later.filter((key) => key.table === table);
  const isPostponed = columns.map((column) => postponed.some((key) => key.column === column));
  const start = `INSERT INTO ${name(table)} ${inBrackets(columns.map(name))} VALUES `;
  const now = rows.map((row) =>
    inBrackets(row.map((value, c) => (isPostponed[c] ? "NULL" : value))),
  );
  const id = columns.indexOf("id");
  if (postponed.length > 0 && id < 0) stop(`${table} has no id to find its rows by.`);
  return {
    inserts: inGroups(table, start, now),
    updates: postponed.flatMap(({ column }) => {
      const c = columns.indexOf(column);
      return inGroups(
        table,
        `UPDATE ${name(table)} SET ${name(column)} = v.column2 FROM (VALUES `,
        rows.flatMap((row) => (row[c] === "NULL" ? [] : [inBrackets([row[id], row[c]])])),
        `) AS v WHERE ${name(table)}."id" = v.column1`,
      );
    }),
  };
}

async function freeze(from: string) {
  const { tables, triggers, isRunning } = await inspect(from);
  if (isRunning) stop("An ingest run is going on. Wait for its end.");
  if (triggers.length > 0) stop(`${from} is already frozen.`);
  await write(
    from,
    tables.flatMap((table) =>
      ["INSERT", "UPDATE", "DELETE"].map(
        (change) =>
          `CREATE TRIGGER ${name(`${FREEZE}${table}_${change.toLowerCase()}`)} BEFORE ${change} ON ${name(table)} BEGIN SELECT RAISE(ABORT, 'This database is being moved'); END`,
      ),
    ),
  );
  console.log(`${from} refuses writes to ${tables.length} tables`);
}

async function unfreeze(from: string) {
  const { triggers } = await inspect(from);
  if (triggers.length === 0) stop(`${from} isn't frozen.`);
  await write(
    from,
    triggers.map((trigger) => `DROP TRIGGER ${name(trigger)}`),
  );
  console.log(`${from} takes writes again`);
}

/** SQL that fills the search index from the jobs, as the app itself does. */
const indexStatements = () =>
  repairIndex(createDb({} as D1Database)).map((statement) => {
    const { sql, params } = statement.toSQL();
    if (params.length > 0) stop("The index's statements have changed: they take parameters now.");
    return sql;
  });

async function copy(from: string, to: string) {
  const [old, target] = await Promise.all([inspect(from), inspect(to)]);
  const { tables, sequences } = old;
  // As many as `freeze` makes: a table that isn't frozen could change during the copy.
  if (old.triggers.length !== tables.length * 3 && !options.rehearsal)
    stop(`${from} isn't frozen.`);
  if (target.triggers.length > 0) stop(`${to} is frozen. Are the two names the wrong way round?`);
  if (old.schema !== target.schema) stop("The two don't have the same migrations.");
  if (target.hasUsers) stop(`${to} already has users. Nothing was copied.`);

  const { ordered, later } = inOrder(tables, old.keys);
  const measured = await measure(from, old, ordered);
  const contents = await readRows(from, measured);
  const statements = measured.map((table, n) => rowStatements(table, contents[n] ?? [], later));
  await write(to, [
    `DELETE FROM ${INDEX}`,
    // The migrations put the skills and roles in.
    ...ordered.toReversed().map((table) => `DELETE FROM ${name(table)}`),
    ...statements.flatMap(({ inserts }) => inserts),
    ...statements.flatMap(({ updates }) => updates),
    `DELETE FROM ${SEQUENCES} WHERE name <> '${MIGRATIONS}'`,
    ...(sequences.length > 0
      ? [`INSERT INTO ${SEQUENCES} (name, seq) VALUES ${sequences.join(", ")}`]
      : []),
    ...indexStatements(),
  ]);
  const total = contents.reduce((sum, rows) => sum + rows.length, 0);
  console.log(`${total} rows of ${tables.length} tables are in ${to}. Now compare them.`);
}

const digest = (rows: string[][]) =>
  createHash("sha256")
    .update(JSON.stringify(rows.map(inBrackets).toSorted()))
    .digest("hex");

async function compare(from: string, to: string) {
  const wrong: string[] = [];
  const check = (what: string, isRight: boolean) => {
    console.log(`${isRight ? "same     " : "DIFFERENT"} ${what}`);
    if (!isRight) wrong.push(what);
  };
  const [old, target] = await Promise.all([inspect(from), inspect(to)]);
  check("tables, indexes and migrations", target.schema === old.schema);
  check("next ids", target.sequences.join() === old.sequences.join());
  // The index is compared too: it was built from the copied jobs, not copied.
  const read = async (database: string) => {
    const measured = await measure(database, old, [...old.tables, INDEX]);
    const contents = await readRows(database, measured);
    return measured.map((table, n) => ({ ...table, digest: digest(contents[n] ?? []) }));
  };
  const [before, after, [orphans, integrity]] = await Promise.all([
    read(from),
    read(to),
    query(to, "PRAGMA foreign_key_check", "PRAGMA quick_check"),
  ]);
  for (const [n, table] of before.entries()) {
    const now = after[n];
    const isSame =
      now?.count === table.count && now.bytes === table.bytes && now.digest === table.digest;
    check(`${table.table}: ${table.count} rows, ${now?.count ?? "none"} in the new one`, isSame);
  }
  check("every reference has its row", orphans?.length === 0);
  check("the new file is sound", integrity?.[0]?.quick_check === "ok");
  if (wrong.length > 0) stop(`${wrong.length} differences. Don't switch to ${to}.`);
  console.log(`${to} holds the same as ${from}`);
}

try {
  const step = STEPS.find((one) => one === positionals[0]);
  const { from, to } = options;
  const needsBoth = step === "copy" || step === "compare";
  if (!step || !from || needsBoth !== Boolean(to) || from === to)
    stop(
      "Usage: node scripts/move-database.ts <copy|compare> --from <old> --to <new> [--rehearsal]\n" +
        "       node scripts/move-database.ts <freeze|unfreeze> --from <old>",
    );
  if (step === "freeze") await freeze(from);
  else if (step === "unfreeze") await unfreeze(from);
  else if (to) await (step === "copy" ? copy : compare)(from, to);
} catch (error) {
  // Any other error could quote a row.
  console.error(error instanceof Refused ? error.message : "Something unexpected went wrong.");
  process.exitCode = 1;
}
