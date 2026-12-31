import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { oneOf } from "./ingest";
import { job } from "./jobs";

/** The five after `saved` are the sent states (ADR 0029). Only `saved` is used until issue #28. */
export const APPLICATION_STATUSES = [
  "saved",
  "applied",
  "interviewing",
  "offer",
  "rejected",
  "withdrawn",
] as const;

const time = (name: string) => integer(name, { mode: "timestamp_ms" });
/** A calendar day, `YYYY-MM-DD`. */
const day = (name: string) => text(name);

/**
 * A user's interest in a job, from saved to its outcome (ADR 0029). Issue #28 adds `cv_snapshot_id`
 * and `cv_recorded_at` with the table they point to.
 */
export const application = sqliteTable(
  "application",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Null for an external application. A job can't be deleted from under one (ADR 0019). */
    jobId: integer("job_id").references(() => job.id),
    externalTitle: text("external_title"),
    externalCompany: text("external_company"),
    externalUrl: text("external_url"),
    /** When a job that has been purged since had closed. */
    externalClosedOn: day("external_closed_on"),
    status: text("status", { enum: APPLICATION_STATUSES }).notNull(),
    /** Null only while `saved`. */
    statusSince: day("status_since"),
    notes: text("notes"),
    nextStepOn: day("next_step_on"),
    nextStepLabel: text("next_step_label"),
    /** The place in Apply next. It stays while the job is closed or sent, so that it can come back. */
    sortOrder: integer("sort_order"),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("application_user_id_job_id_unique").on(table.userId, table.jobId),
    index("application_user_id_status_sort_order_idx").on(
      table.userId,
      table.status,
      table.sortOrder,
    ),
    check("application_status_check", oneOf(table.status, APPLICATION_STATUSES)),
    check(
      "application_job_check",
      sql`${table.jobId} is not null or (${table.externalTitle} is not null and ${table.externalCompany} is not null)`,
    ),
    check(
      "application_status_since_check",
      sql`${table.status} = 'saved' or ${table.statusSince} is not null`,
    ),
    check(
      "application_next_step_check",
      sql`${table.nextStepLabel} is null or ${table.nextStepOn} is not null`,
    ),
  ],
);
