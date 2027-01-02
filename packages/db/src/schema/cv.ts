import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { user } from "./auth";
import { oneOf } from "./ingest";
import { role, skill } from "./skills";

export const CV_LANGUAGES = ["en", "it"] as const;
export const CV_TEMPLATES = ["letter", "compact"] as const;
/** CEFR levels, and `native`. */
export const LANGUAGE_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2", "native"] as const;
export const MAX_SKILL_YEARS = 40;

const time = (name: string) => integer(name, { mode: "timestamp_ms" });

/** A user's CV, in one language (ADR 0026). */
export const cv = sqliteTable(
  "cv",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Of the user's own text, and of all that is printed around it. */
    language: text("language", { enum: CV_LANGUAGES }).notNull(),
    targetRoleId: integer("target_role_id").references(() => role.id),
    /** JSON, a `CvContent` of the version beside it. Only core's `parseCvContent` reads it. */
    content: text("content").notNull(),
    contentSchemaVersion: integer("content_schema_version").notNull(),
    template: text("template", { enum: CV_TEMPLATES }).notNull(),
    templateOptions: text("template_options").notNull(),
    clonedFromCvId: text("cloned_from_cv_id").references((): AnySQLiteColumn => cv.id, {
      onDelete: "set null",
    }),
    /** A copy in another language, whose text nobody has touched yet (ADR 0026). */
    needsTranslation: integer("needs_translation", { mode: "boolean" }).notNull().default(false),
    createdAt: time("created_at").notNull(),
    updatedAt: time("updated_at").notNull(),
  },
  (table) => [
    index("cv_user_id_idx").on(table.userId),
    check("cv_language_check", oneOf(table.language, CV_LANGUAGES)),
    check("cv_template_check", oneOf(table.template, CV_TEMPLATES)),
  ],
);

/** A skill that the user put on a CV: the only home of a CV's skills and spoken languages. */
export const cvSkill = sqliteTable(
  "cv_skill",
  {
    cvId: text("cv_id")
      .notNull()
      .references(() => cv.id, { onDelete: "cascade" }),
    skillId: integer("skill_id")
      .notNull()
      .references(() => skill.id),
    /** 0 is under a year, null is not said. */
    years: integer("years"),
    /** Of a spoken language only, which core checks. */
    level: text("level", { enum: LANGUAGE_LEVELS }),
  },
  (table) => [
    primaryKey({ columns: [table.cvId, table.skillId] }),
    check(
      "cv_skill_years_check",
      sql`${table.years} between 0 and ${sql.raw(String(MAX_SKILL_YEARS))}`,
    ),
    check("cv_skill_level_check", oneOf(table.level, LANGUAGE_LEVELS)),
  ],
);
