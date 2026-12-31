import { sql, type SQL } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

export const RUN_TRIGGERS = ["cron", "manual"] as const;
export const SOURCE_RUN_STATUSES = ["ok", "degraded", "failed"] as const;

/** Drizzle's `enum` is a type only: this makes the database refuse other values too. */
export const oneOf = (column: AnySQLiteColumn, values: readonly string[]): SQL =>
  sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(", "))})`;

/**
 * What a source's last runs left behind. Everything fixed about a source is in code. A company's board
 * is a source too, keyed `<ats>:<slug>`: its row follows the company list at every run (ADR 0019).
 */
export const source = sqliteTable("source", {
  key: text("key").primaryKey(),
  /** The code that reads it. Differs from the key only when many boards share one (ADR 0019). */
  adapter: text("adapter").notNull(),
  /** The company, for a board. Null for the other sources, whose names are in code. */
  name: text("name"),
  /** When a board left the company list. Null while it is on it. */
  removedAt: integer("removed_at", { mode: "timestamp_ms" }),
  /** The owner's own switch. Nothing else changes it. */
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  highWaterMark: text("high_water_mark"),
  /** Null until the first successful run, so what is stored before then is backlog (ADR 0025). */
  lastOkRunAt: integer("last_ok_run_at", { mode: "timestamp_ms" }),
  /** The daily request budget: how many requests were made on which UTC day. */
  requestDay: text("request_day"),
  requestCount: integer("request_count").notNull().default(0),
  /** When the owner asked for everything we have from it to be deleted. Null once that is done. */
  purgeRequestedAt: integer("purge_requested_at", { mode: "timestamp_ms" }),
  /** When the purge last did a part of its work. No run starts right after that. */
  purgeWorkedAt: integer("purge_worked_at", { mode: "timestamp_ms" }),
});

/** One row per Workflow run, kept for a year (ADR 0018). */
export const ingestRun = sqliteTable(
  "ingest_run",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** The Workflow instance, so that a repeated first step finds its run again. */
    instanceId: text("instance_id"),
    trigger: text("trigger", { enum: RUN_TRIGGERS }).notNull(),
    status: text("status", { enum: ["running", "ok", "partial", "failed"] }).notNull(),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
  },
  (table) => [uniqueIndex("ingest_run_instance_id_unique").on(table.instanceId)],
);

/** One source's part of a run. */
export const sourceRun = sqliteTable(
  "source_run",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ingestRunId: integer("ingest_run_id")
      .notNull()
      .references(() => ingestRun.id, { onDelete: "cascade" }),
    sourceKey: text("source_key")
      .notNull()
      .references(() => source.key),
    status: text("status", { enum: SOURCE_RUN_STATUSES }).notNull(),
    /** Every item the source sent: stored, invalid or outside the allowlist. */
    fetched: integer("fetched").notNull(),
    new: integer("new").notNull(),
    updated: integer("updated").notNull(),
    closed: integer("closed").notNull().default(0),
    reopened: integer("reopened").notNull().default(0),
    invalid: integer("invalid").notNull(),
    /** Why it isn't `ok`, as a short code. Never text from the source. */
    problem: text("problem"),
    durationMs: integer("duration_ms").notNull(),
  },
  (table) => [
    uniqueIndex("source_run_run_source_unique").on(table.ingestRunId, table.sourceKey),
    index("source_run_source_key_id_idx").on(table.sourceKey, table.id),
    check("source_run_status_check", oneOf(table.status, SOURCE_RUN_STATUSES)),
  ],
);
