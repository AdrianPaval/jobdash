import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { cv } from "./cv";

/** A user's settings (ADR 0026). There is no row until the first change, only the defaults. */
export const userPref = sqliteTable("user_pref", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** Search's two toggles, shared with Market insights. */
  scopeRemote: integer("scope_remote", { mode: "boolean" }).notNull().default(true),
  scopeItaly: integer("scope_italy", { mode: "boolean" }).notNull().default(true),
  /** The CV that jobs are matched against. */
  activeCvId: text("active_cv_id").references(() => cv.id, { onDelete: "set null" }),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
