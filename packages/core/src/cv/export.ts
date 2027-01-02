import type { Db } from "@jobdash/db/client";
import { cv, cvSkill, cvSnapshot } from "@jobdash/db/schema/cv";
import { role, skill } from "@jobdash/db/schema/skills";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { activeCvIdOf } from "../account/active-cv";
import { italianLabel } from "../labels";
import { CvContent, keepTags, parseCvContent } from "./content";
import { readTemplateOptions } from "./template-options";

type Json = null | string | number | boolean | Json[] | { [key: string]: Json };

/**
 * An entry's `id` stays out, and its `skillIds` become `skills`, by their slugs (ADR 0026). It takes
 * content of any shape, because a CV that can't be read is exported too.
 */
function withoutIds(value: Json, slugOf: Map<number, string>): Json {
  if (Array.isArray(value)) return value.map((one) => withoutIds(one, slugOf));
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, inner]): [string, Json][] => {
      if (key === "id") return [];
      if (key !== "skillIds") return [[key, withoutIds(inner, slugOf)]];
      const skills = [inner]
        .flat()
        .flatMap((id) =>
          typeof id === "number" ? (slugOf.get(id) ?? []) : [withoutIds(id, slugOf)],
        );
      return [["skills", skills]];
    }),
  );
}

type JsonSchema = {
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  anyOf?: JsonSchema[];
  [keyword: string]: unknown;
};

/** The same change, made to the schema. No other field may appear, so a new kind of ID shows up. */
function schemaWithoutIds(schema: JsonSchema): JsonSchema {
  const { properties, required, items, anyOf, ...rest } = schema;
  const { skillIds, ...others } = properties ?? {};
  const kept = Object.entries(others).flatMap(([key, inner]) =>
    key === "id" ? [] : [[key, schemaWithoutIds(inner)]],
  );
  return {
    ...rest,
    ...(items && { items: schemaWithoutIds(items) }),
    ...(anyOf && { anyOf: anyOf.map(schemaWithoutIds) }),
    ...(properties && {
      properties: {
        ...(Object.fromEntries(kept) as Record<string, JsonSchema>),
        ...(skillIds && {
          skills: { type: "array", items: { type: "string" }, maxItems: skillIds.maxItems },
        }),
      },
      required: (required ?? []).filter((key) => key !== "id" && key !== "skillIds"),
      additionalProperties: false,
    }),
  };
}

/** The JSON Schema of a CV's `content` in the export. Of `CvContent` it lacks what JSON Schema can't say. */
export const exportedContentSchema = () =>
  schemaWithoutIds(z.toJSONSchema(CvContent, { io: "input" }) as JsonSchema);

/** The user's CVs, for the data export. */
export async function exportCvs(db: Db, userId: string) {
  const [rows, skills, [active], catalog] = await db.batch([
    db
      .select({ cv, role: { slug: role.slug, en: role.labelEn, it: italianLabel(role) } })
      .from(cv)
      .leftJoin(role, eq(role.id, cv.targetRoleId))
      .where(eq(cv.userId, userId))
      .orderBy(asc(cv.createdAt), asc(cv.id)),
    db
      .select({
        cvId: cvSkill.cvId,
        id: skill.id,
        slug: skill.slug,
        label: { en: skill.labelEn, it: italianLabel(skill) },
        years: cvSkill.years,
        level: cvSkill.level,
      })
      .from(cvSkill)
      .innerJoin(cv, eq(cv.id, cvSkill.cvId))
      .innerJoin(skill, eq(skill.id, cvSkill.skillId))
      .where(eq(cv.userId, userId))
      .orderBy(asc(skill.slug)),
    db
      .select({ id: cv.id })
      .from(cv)
      .where(eq(cv.id, activeCvIdOf(userId))),
    db.select({ id: skill.id, slug: skill.slug }).from(skill),
  ]);
  const slugOf = new Map(catalog.map(({ id, slug }) => [id, slug]));
  const nameOf = new Map(rows.map(({ cv: { id, name } }) => [id, name]));
  return rows.map(({ cv: row, role: target }) => {
    const parsed = parseCvContent(row.content, row.contentSchemaVersion);
    const own = skills.filter(({ cvId }) => cvId === row.id);
    return {
      name: row.name,
      language: row.language,
      isActive: row.id === active?.id,
      targetRole: target?.slug ? target : null,
      skills: own.map(({ slug, label, years, level }) => ({ slug, label, years, level })),
      template: row.template,
      // As they are stored when they can't be read: one bad CV must not stop the export.
      templateOptions: readTemplateOptions(row.templateOptions) ?? row.templateOptions,
      clonedFrom: nameOf.get(row.clonedFromCvId ?? "") ?? null,
      needsTranslation: row.needsTranslation,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      content: parsed.ok
        ? withoutIds(keepTags(parsed.content, new Set(own.map(({ id }) => id))), slugOf)
        : null,
      // It is theirs, whatever is wrong with it.
      ...(!parsed.ok && { contentAsStored: withoutIds(parsed.raw as Json, slugOf) }),
    };
  });
}

/** A skill as a copy keeps it. */
const FrozenSkills = z.array(z.looseObject({ skillId: z.number(), slug: z.string() }));
const FrozenRole = z.looseObject({ label: z.string() });

/** What is stored as JSON, or null when it can't be read: one bad copy must not stop the export. */
function readStored<T>(schema: z.ZodType<T>, stored: string | null): T | null {
  try {
    return schema.parse(JSON.parse(stored ?? "null"));
  } catch {
    return null;
  }
}

/** The copies of CVs kept with the user's applications, each with a number to name it by. */
export async function exportSentCvs(db: Db, userId: string) {
  const rows = await db
    .select()
    .from(cvSnapshot)
    .where(eq(cvSnapshot.userId, userId))
    .orderBy(asc(cvSnapshot.createdAt), asc(cvSnapshot.id));
  const sentCvs = rows.map((row, index) => {
    const frozen = readStored(FrozenSkills, row.skills) ?? [];
    const slugOf = new Map(frozen.map(({ skillId, slug }) => [skillId, slug]));
    const parsed = parseCvContent(row.content, row.contentSchemaVersion);
    return {
      number: index + 1,
      name: row.cvName,
      language: row.language,
      targetRole: readStored(FrozenRole, row.targetRole)?.label ?? null,
      skills: frozen.map(({ slug, label, years, level }) => ({ slug, label, years, level })),
      template: row.template,
      templateOptions: readTemplateOptions(row.templateOptions) ?? row.templateOptions,
      keptAt: row.createdAt,
      content: withoutIds(parsed.ok ? parsed.content : (parsed.raw as Json), slugOf),
    };
  });
  return { sentCvs, numbers: new Map(rows.map(({ id }, index) => [id, index + 1])) };
}
