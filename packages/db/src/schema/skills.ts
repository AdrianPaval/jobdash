import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { oneOf } from "./ingest";

/** The fixed coarse type of a skill (ADR 0017). It decides how much the skill weighs (ADR 0020). */
export const SKILL_CATEGORIES = [
  "programming_language",
  "framework_library",
  "cloud_platform",
  "database",
  "tool",
  "practice",
  "domain_knowledge",
  "soft_skill",
  "spoken_language",
] as const;
const LANGS = ["en", "it"] as const;
/** Where an alias comes from. The seed replaces its own, never the owner's. */
export const ALIAS_ORIGINS = ["esco", "onet", "curated", "owner"] as const;

const time = (name: string) => integer(name, { mode: "timestamp_ms" });

/** The curated skills. Their rows come from `packages/db/seed`, by a migration. */
export const skill = sqliteTable(
  "skill",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    slug: text("slug").notNull().unique(),
    labelEn: text("label_en").notNull(),
    /** Null when it is the English one, as most names of tools are. */
    labelIt: text("label_it"),
    category: text("category", { enum: SKILL_CATEGORIES }).notNull(),
    escoUri: text("esco_uri"),
    addedInTaxonomyVersion: integer("added_in_taxonomy_version").notNull(),
    /** Out of the taxonomy since then: no job gets it any more, and those that have it keep it. */
    retiredAt: time("retired_at"),
    createdAt: time("created_at").notNull(),
  },
  (table) => [check("skill_category_check", oneOf(table.category, SKILL_CATEGORIES))],
);

/** Every name of a skill, its labels included, in any language. */
export const skillAlias = sqliteTable(
  "skill_alias",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    skillId: integer("skill_id")
      .notNull()
      .references(() => skill.id, { onDelete: "cascade" }),
    alias: text("alias").notNull(),
    matchKey: text("match_key").notNull(),
    /** Null when it is the same in both. */
    lang: text("lang", { enum: LANGS }),
    origin: text("origin", { enum: ALIAS_ORIGINS }).notNull(),
    /** Also an everyday word, such as "Go": the dictionary skips it. */
    isAmbiguous: integer("is_ambiguous", { mode: "boolean" }).notNull(),
  },
  (table) => [
    uniqueIndex("skill_alias_match_key_skill_id_unique").on(table.matchKey, table.skillId),
    index("skill_alias_skill_id_idx").on(table.skillId),
    check("skill_alias_lang_check", oneOf(table.lang, LANGS)),
    check("skill_alias_origin_check", oneOf(table.origin, ALIAS_ORIGINS)),
  ],
);

/** The curated role families, such as Frontend Developer. */
export const role = sqliteTable("role", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  labelEn: text("label_en").notNull(),
  labelIt: text("label_it"),
  retiredAt: time("retired_at"),
  createdAt: time("created_at").notNull(),
});

/** What a title may say for a role. */
export const roleAlias = sqliteTable(
  "role_alias",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    roleId: integer("role_id")
      .notNull()
      .references(() => role.id, { onDelete: "cascade" }),
    alias: text("alias").notNull(),
    /** One title says one role, so a key belongs to one only. */
    matchKey: text("match_key").notNull().unique(),
    lang: text("lang", { enum: LANGS }),
    origin: text("origin", { enum: ALIAS_ORIGINS }).notNull(),
  },
  (table) => [
    index("role_alias_role_id_idx").on(table.roleId),
    check("role_alias_lang_check", oneOf(table.lang, LANGS)),
    check("role_alias_origin_check", oneOf(table.origin, ALIAS_ORIGINS)),
  ],
);

/** The app's few settings, one JSON value each (ADR 0018). */
export const appSetting = sqliteTable("app_setting", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: time("updated_at").notNull(),
});
