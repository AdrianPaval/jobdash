import { sql, type SQL } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * The full-text index of the open jobs, `rowid` being the job's id. It is a virtual table that a
 * hand-written migration creates, so it is left out of `./index`: Drizzle would create a plain one.
 */
export const jobFts = sqliteTable("job_fts", {
  rowid: integer("rowid").primaryKey(),
  title: text("title").notNull(),
  company: text("company").notNull(),
  roleLabels: text("role_labels").notNull(),
  skillLabels: text("skill_labels").notNull(),
});

/** The rows that have, for each of these words, one that starts with it. Words hold no quotes. */
export const matchesWords = (words: string[]): SQL =>
  sql`${sql.raw("job_fts")} match ${words.map((word) => `"${word}"*`).join(" ")}`;
