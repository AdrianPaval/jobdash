import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import { oneOf, source } from "./ingest";
import { role, skill } from "./skills";

/** The kinds of job we keep. Everything else is dropped before it is stored (ADR 0016). */
export const CATEGORIES = [
  "software",
  "data",
  "devops",
  "qa",
  "design",
  "product",
  "it_support",
  "security",
] as const;
export const WORK_MODES = ["remote", "hybrid", "onsite", "unknown"] as const;
export const SALARY_PERIODS = ["year", "month", "day", "hour"] as const;
export const SALARY_ORIGINS = ["field", "text"] as const;
export const CLOSE_REASONS = ["expired", "gone_410", "status_closed", "absent", "stale"] as const;
export const SENIORITIES = ["intern", "junior", "mid", "senior", "lead", "unknown"] as const;
/** `dictionary` is final for now. The last two wait for the AI step (issue #13). */
export const SKILLS_STATUSES = ["pending", "dictionary", "done", "llm_skipped"] as const;
export const IMPORTANCES = ["required", "preferred", "unspecified"] as const;
export const EXTRACTION_METHODS = ["dict", "llm", "both"] as const;

const time = (name: string) => integer(name, { mode: "timestamp_ms" });

export const company = sqliteTable("company", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  /** The name without case, accents, punctuation or legal form. Companies are matched on it. */
  nameKey: text("name_key").notNull().unique(),
  websiteUrl: text("website_url"),
  logoUrl: text("logo_url"),
  createdAt: time("created_at").notNull(),
});

/** What users see: one opening, however many sources list it. */
export const job = sqliteTable(
  "job",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** Company + title. Insights count these, so one opening in five cities counts once. */
    requisitionKey: text("requisition_key").notNull(),
    /** Company, title and place: other sources' postings are matched on it. Null when the place isn't known. */
    fingerprint: text("fingerprint"),
    companyId: integer("company_id")
      .notNull()
      .references(() => company.id),
    /** Null only between the two inserts that create a job and its first posting. */
    representativePostingId: integer("representative_posting_id").references(
      (): AnySQLiteColumn => posting.id,
    ),
    title: text("title").notNull(),
    workMode: text("work_mode", { enum: WORK_MODES }).notNull(),
    postedAt: time("posted_at").notNull(),
    isRemote: integer("is_remote", { mode: "boolean" }).notNull(),
    italyEligible: integer("italy_eligible", { mode: "boolean" }).notNull(),
    firstSeenAt: time("first_seen_at").notNull(),
    lastSeenAt: time("last_seen_at").notNull(),
    closedAt: time("closed_at"),
    updatedAt: time("updated_at").notNull(),
    /** Null when the title names none that we know. */
    roleId: integer("role_id").references(() => role.id),
    seniority: text("seniority", { enum: SENIORITIES }).notNull().default("unknown"),
    skillsStatus: text("skills_status", { enum: SKILLS_STATUSES }).notNull().default("pending"),
    /** The `content_hash` of the posting that the skills were read from. */
    skillsContentHash: text("skills_content_hash"),
    /** The taxonomy and the scoring config they were worked out with. */
    taxonomyVersion: integer("taxonomy_version"),
    scoringVersion: integer("scoring_version"),
    /** Of all its skills, so that a match reads only those it shares with a CV (ADR 0020). */
    skillWeightTotal: real("skill_weight_total").notNull().default(0),
    skillCount: integer("skill_count").notNull().default(0),
  },
  (table) => [
    index("job_requisition_key_idx").on(table.requisitionKey),
    index("job_fingerprint_first_seen_at_idx").on(table.fingerprint, table.firstSeenAt),
    index("job_first_seen_at_idx").on(table.firstSeenAt),
    index("job_open_posted_at_idx")
      .on(table.postedAt, table.id)
      .where(sql`${table.closedAt} is null`),
    check("job_work_mode_check", oneOf(table.workMode, WORK_MODES)),
    check("job_seniority_check", oneOf(table.seniority, SENIORITIES)),
    check("job_skills_status_check", oneOf(table.skillsStatus, SKILLS_STATUSES)),
  ],
);

/** One source's record of a job. Never shown by itself. */
export const posting = sqliteTable(
  "posting",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sourceKey: text("source_key")
      .notNull()
      .references(() => source.key),
    /** The source's own id. */
    sourceId: text("source_id").notNull(),
    jobId: integer("job_id")
      .notNull()
      .references(() => job.id),
    companyId: integer("company_id")
      .notNull()
      .references(() => company.id),
    title: text("title").notNull(),
    category: text("category", { enum: CATEGORIES }).notNull(),
    /** The source's page, for the credit. */
    url: text("url").notNull(),
    applyUrl: text("apply_url").notNull(),
    /** Of the title and the description: a change means the skills have to be read again. */
    contentHash: text("content_hash").notNull(),
    hasFullDescription: integer("has_full_description", { mode: "boolean" }).notNull(),
    workMode: text("work_mode", { enum: WORK_MODES }).notNull(),
    /** JSON list of ISO country codes. `[]` is worldwide, null is not known. */
    eligibleCountries: text("eligible_countries"),
    locationText: text("location_text"),
    city: text("city"),
    country: text("country"),
    salaryMin: real("salary_min"),
    salaryMax: real("salary_max"),
    salaryCurrency: text("salary_currency"),
    salaryPeriod: text("salary_period", { enum: SALARY_PERIODS }),
    /** The source's own words, when it gives an amount that we can't place. */
    salaryText: text("salary_text"),
    /** Whether the source gave the amounts above in a field, or we read them in its text (ADR 0025). */
    salaryOrigin: text("salary_origin", { enum: SALARY_ORIGINS }),
    /** In whole euros a year. Null when it can't be said, as for a daily rate. */
    salaryAnnualEurMin: integer("salary_annual_eur_min"),
    salaryAnnualEurMax: integer("salary_annual_eur_max"),
    /** What the text was read with, and what the euros were worked out with. */
    salaryParserVersion: integer("salary_parser_version"),
    salaryConfigVersion: integer("salary_config_version"),
    postedAt: time("posted_at"),
    expiresAt: time("expires_at"),
    /** Stored before its source's first successful run finished, so its true start isn't known. */
    isBacklog: integer("is_backlog", { mode: "boolean" }).notNull(),
    firstSeenAt: time("first_seen_at").notNull(),
    lastSeenAt: time("last_seen_at").notNull(),
    lastSeenRunId: integer("last_seen_run_id").notNull(),
    missedOkRuns: integer("missed_ok_runs").notNull().default(0),
    closedAt: time("closed_at"),
    closeReason: text("close_reason", { enum: CLOSE_REASONS }),
    reopenedCount: integer("reopened_count").notNull().default(0),
    updatedAt: time("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("posting_source_key_source_id_unique").on(table.sourceKey, table.sourceId),
    index("posting_job_id_idx").on(table.jobId),
    index("posting_open_source_key_idx")
      .on(table.sourceKey)
      .where(sql`${table.closedAt} is null`),
    index("posting_closed_at_idx").on(table.closedAt),
    check("posting_category_check", oneOf(table.category, CATEGORIES)),
    check("posting_work_mode_check", oneOf(table.workMode, WORK_MODES)),
    check("posting_salary_period_check", oneOf(table.salaryPeriod, SALARY_PERIODS)),
    check("posting_salary_origin_check", oneOf(table.salaryOrigin, SALARY_ORIGINS)),
    check("posting_close_reason_check", oneOf(table.closeReason, CLOSE_REASONS)),
  ],
);

/** Apart from `posting`, which stays small, and deleted 90 days after the job closes. */
export const postingDescription = sqliteTable("posting_description", {
  postingId: integer("posting_id")
    .primaryKey()
    .references(() => posting.id, { onDelete: "cascade" }),
  htmlSanitized: text("html_sanitized").notNull(),
  textPlain: text("text_plain").notNull(),
  contentHash: text("content_hash").notNull(),
});

/** A skill that a job asks for. */
export const jobSkill = sqliteTable(
  "job_skill",
  {
    jobId: integer("job_id")
      .notNull()
      .references(() => job.id, { onDelete: "cascade" }),
    skillId: integer("skill_id")
      .notNull()
      .references(() => skill.id),
    importance: text("importance", { enum: IMPORTANCES }).notNull(),
    method: text("method", { enum: EXTRACTION_METHODS }).notNull(),
    /** The posting's own words for it. */
    mention: text("mention").notNull(),
    weight: real("weight").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.jobId, table.skillId] }),
    // Holds everything the job match reads (ADR 0020).
    index("job_skill_skill_id_job_id_weight_idx").on(table.skillId, table.jobId, table.weight),
    check("job_skill_importance_check", oneOf(table.importance, IMPORTANCES)),
    check("job_skill_method_check", oneOf(table.method, EXTRACTION_METHODS)),
  ],
);
