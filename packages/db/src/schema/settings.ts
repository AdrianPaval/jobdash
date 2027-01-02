import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** The app's few settings, one JSON value each (ADR 0018). */
export const appSetting = sqliteTable("app_setting", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
