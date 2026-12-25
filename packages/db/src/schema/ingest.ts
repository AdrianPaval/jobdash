import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** One row per Workflow run, kept for a year (ADR 0018). */
export const ingestRun = sqliteTable("ingest_run", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  trigger: text("trigger", { enum: ["cron", "manual"] }).notNull(),
  status: text("status", { enum: ["running", "ok", "partial", "failed"] }).notNull(),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
  finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
});
