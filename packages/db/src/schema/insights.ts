import { integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Every number of the market insights that is stored (ADR 0025). Later ones join this list. */
export const METRICS = [
  "pool_size",
  "skill_demand",
  "skill_share",
  "skill_required_share",
  "new_jobs",
  "open_jobs",
  "salary_p25",
  "salary_p50",
  "salary_p75",
  "salary_disclosed_share",
] as const;
/** One for each state of Search's Remote and Italy toggles. */
export const STAT_SCOPES = ["remote", "italy", "global", "remote_italy_ok"] as const;

/** What takes the scope's place for salaries: in Italy, or remote, open to Italy and not in it. */
export const SALARY_MARKETS = ["italy_based", "remote_italy"] as const;

/**
 * One number of one day, for one role in one scope. It says nothing about any user. The key's order
 * serves the page: a role's skills on one day, and one skill over many days. The values of `metric` and
 * `scope` have no CHECK, because SQLite can't widen one without a new table.
 */
export const marketStat = sqliteTable(
  "market_stat",
  {
    metric: text("metric", { enum: METRICS }).notNull(),
    scope: text("scope", { enum: [...STAT_SCOPES, ...SALARY_MARKETS] }).notNull(),
    /** 0 is all tech roles, so this can't reference `role`. */
    roleId: integer("role_id").notNull().default(0),
    /** YYYY-MM-DD, in UTC. */
    day: text("day").notNull(),
    /** 0 for a number that isn't about a skill. */
    skillId: integer("skill_id").notNull().default(0),
    /** What else the number is about, such as a level or a source. "week" is the sum of a whole week. */
    bucket: text("bucket").notNull().default(""),
    value: real("value").notNull(),
    /** How many requisitions it was worked out from. Readers decide whether that is enough. */
    sampleSize: integer("sample_size").notNull(),
    /** The definition of the metric that it was worked out with. */
    version: integer("version").notNull(),
  },
  // The migration adds WITHOUT ROWID, which Drizzle can't say: the rows live in this key.
  (table) => [
    primaryKey({
      columns: [table.metric, table.scope, table.roleId, table.day, table.skillId, table.bucket],
    }),
  ],
);

/** The days that have been worked out. They stay when their numbers are kept by the week only. */
export const marketDay = sqliteTable("market_day", {
  day: text("day").primaryKey(),
  /** Null while its numbers are being written: nobody is shown such a day. */
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  /** JSON list: the sources that didn't answer well that day. */
  degradedSources: text("degraded_sources").notNull(),
  /** JSON: the version of each metric that day. */
  metricVersions: text("metric_versions").notNull(),
});
