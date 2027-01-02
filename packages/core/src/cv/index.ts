import { cv, cvSkill, type CV_TEMPLATES } from "@jobdash/db/schema/cv";
import { role, skill, type SKILL_CATEGORIES } from "@jobdash/db/schema/skills";
import { and, asc, desc, eq, exists, ne, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { BatchItem } from "drizzle-orm/batch";
import { can, type Actor } from "../access/index";
import { activateCv, activateIfNone, activeCvIdOf, handOverActiveCv } from "../account/active-cv";
import type { Deps } from "../create-core";
import { insertCapped } from "../insert-capped";
import { italianLabel, type Label } from "../labels";
import { fail, ok, type Result } from "../result";
import {
  emptyCvContent,
  keepTags,
  logDamage,
  parseCvContent,
  type CvContent,
  type CvDamage,
  type CvLanguage,
} from "./content";
import { CV_CAPS } from "./limits";
import { ownCv, roleLabel } from "./own-cv";
import type { CvCopy, CvSkillInput, NewCv } from "./schemas";
import {
  DEFAULT_TEMPLATE_OPTIONS,
  readTemplateOptions,
  type CvTemplateOptions,
} from "./template-options";
import { followRole, updateCv } from "./update";
import { newCvRow } from "./whole-cv";

export type CvSummary = {
  id: string;
  name: string;
  language: CvLanguage;
  isActive: boolean;
  role: Label | null;
  skillCount: number;
  updatedAt: Date;
  /** The CV it is a copy of, as long as that one is there. */
  clonedFrom: { id: string; name: string } | null;
};
export type CvSkill = CvSkillInput & {
  label: Label;
  /** The Compact template groups them by it. */
  category: (typeof SKILL_CATEGORIES)[number];
  isLanguage: boolean;
  /** Out of the list since it was picked. It stays until the user removes it. */
  isRetired: boolean;
};
export type Cv = Omit<CvSummary, "skillCount"> & {
  targetRoleId: number | null;
  skills: CvSkill[];
  template: (typeof CV_TEMPLATES)[number];
  templateOptions: CvTemplateOptions;
  /** What is written on its page. Null when what is stored can't be read. */
  content: CvContent | null;
  /** Its text is still in the language of the CV it was copied from. */
  needsTranslation: boolean;
  /** Only there when it can't be read: all of it exactly as it is stored, and the first thing wrong. */
  damaged?: CvDamage & { stored: string };
};

type NewlyMade = { id: string; name: string; isActive: boolean };

/** Drizzle can't tell that a CV without a role has no labels either. */
const labelOrNone = (label: { en: string | null; it: string | null } | null) =>
  label?.en ? (label as Label) : null;

export const createCv = (deps: Deps, actor: Actor) => {
  const { db, clock, ids } = deps;
  const { userId } = actor;
  const mayManage = can(actor.role, "cv:manage");
  const source = alias(cv, "source");
  const isActive = sql<number>`${cv.id} is ${activeCvIdOf(userId)}`.mapWith(Boolean);
  const order = [desc(isActive), desc(cv.updatedAt), desc(cv.createdAt), asc(cv.id)];

  /** Some of this user's CVs, with all that is on them. The active one first, then the last edited. */
  const readCvs = async (which: SQL | undefined): Promise<Cv[]> => {
    const [rows, allSkills] = await db.batch([
      db
        .select({
          id: cv.id,
          name: cv.name,
          language: cv.language,
          isActive,
          targetRoleId: cv.targetRoleId,
          role: { en: role.labelEn, it: italianLabel(role) },
          updatedAt: cv.updatedAt,
          template: cv.template,
          needsTranslation: cv.needsTranslation,
          // D1 answers a batch by column name, so two columns can't both be called "id".
          sourceId: sql<string | null>`${source.id}`.as("source_id"),
          sourceName: sql<string | null>`${source.name}`.as("source_name"),
          sourceLanguage: sql<string | null>`${source.language}`.as("source_language"),
          storedOptions: cv.templateOptions,
          stored: cv.content,
          version: cv.contentSchemaVersion,
        })
        .from(cv)
        .leftJoin(role, eq(role.id, cv.targetRoleId))
        .leftJoin(source, eq(source.id, cv.clonedFromCvId))
        .where(and(eq(cv.userId, userId), which))
        .orderBy(...order),
      db
        .select({
          cvId: cvSkill.cvId,
          skillId: skill.id,
          label: { en: skill.labelEn, it: italianLabel(skill) },
          category: skill.category,
          isLanguage: sql<number>`${skill.category} = 'spoken_language'`.mapWith(Boolean),
          isRetired: sql<number>`${skill.retiredAt} is not null`.mapWith(Boolean),
          years: cvSkill.years,
          level: cvSkill.level,
        })
        .from(cvSkill)
        .innerJoin(cv, eq(cv.id, cvSkill.cvId))
        .innerJoin(skill, eq(skill.id, cvSkill.skillId))
        .where(and(eq(cv.userId, userId), which))
        .orderBy(asc(skill.id)),
    ]);
    return rows.map((row) => {
      const { stored, version, storedOptions, sourceId, sourceName, sourceLanguage, ...rest } = row;
      const parsed = parseCvContent(stored, version);
      const skills = allSkills.flatMap(({ cvId, ...one }) => (cvId === rest.id ? [one] : []));
      const onCv = new Set(skills.map(({ skillId }) => skillId));
      return {
        ...rest,
        role: labelOrNone(rest.role),
        clonedFrom: sourceId && sourceName ? { id: sourceId, name: sourceName } : null,
        skills,
        templateOptions: readTemplateOptions(storedOptions) ?? DEFAULT_TEMPLATE_OPTIONS,
        // Once both are in one language there is nothing left to translate.
        needsTranslation:
          rest.needsTranslation && sourceLanguage !== null && sourceLanguage !== rest.language,
        ...(parsed.ok
          ? { content: keepTags(parsed.content, onCv) }
          : { content: null, damaged: { ...parsed.issue, stored } }),
      };
    });
  };
  /** Adds a CV as long as the user may have one more. Their first one is active at once. */
  const add = async (
    row: typeof cv.$inferSelect,
    also: (exists: SQL) => BatchItem<"sqlite">[] = () => [],
  ): Promise<Result<NewlyMade, "cap_reached">> => {
    const { id, name, createdAt: now } = row;
    const made = await insertCapped(db, {
      ...{ table: cv, row, countWhere: eq(cv.userId, userId), cap: CV_CAPS[actor.role] },
      also: (condition) => [
        ...also(condition),
        activateIfNone(db, { userId, cvId: id, condition, now }),
      ],
    });
    if (!made.ok) return made;
    const [active] = await db
      .select({ id: cv.id })
      .from(cv)
      .where(eq(cv.id, activeCvIdOf(userId)));
    return ok({ id, name, isActive: active?.id === id });
  };

  return {
    /** The active one first, then the last edited. And how many this user may keep. */
    list: async (): Promise<Result<{ cvs: CvSummary[]; cap: number }, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const rows = await db
        .select({
          id: cv.id,
          name: cv.name,
          language: cv.language,
          isActive,
          role: { en: role.labelEn, it: italianLabel(role) },
          skillCount: db.$count(cvSkill, eq(cvSkill.cvId, cv.id)),
          updatedAt: cv.updatedAt,
          clonedFrom: { id: source.id, name: source.name },
        })
        .from(cv)
        .leftJoin(role, eq(role.id, cv.targetRoleId))
        .leftJoin(source, eq(source.id, cv.clonedFromCvId))
        .where(eq(cv.userId, userId))
        .orderBy(...order);
      const cvs = rows.map((row) => ({ ...row, role: labelOrNone(row.role) }));
      return ok({ cvs, cap: CV_CAPS[actor.role] });
    },

    get: async ({ id }: { id: string }): Promise<Result<Cv, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const [found] = await readCvs(eq(cv.id, id));
      if (!found) return fail("not_found");
      if (found.damaged) logDamage(found.damaged);
      return ok(found);
    },

    /** All of them, text included. Apart from `list`, which every page asks for. */
    listWhole: async (): Promise<Result<Cv[], "not_found">> =>
      mayManage ? ok(await readCvs(undefined)) : fail("not_found"),

    /** The user's first CV is active at once. */
    create: async (
      input: NewCv,
    ): Promise<Result<NewlyMade, "not_found" | "invalid_input" | "cap_reached">> => {
      if (!mayManage) return fail("not_found");
      const { language, targetRoleId } = input;
      const headline = await roleLabel(db, targetRoleId, language);
      if (targetRoleId !== null && headline === null) return fail("invalid_input");
      const id = ids.new();
      const now = new Date(clock.now());
      const name = input.name || `${headline ?? "CV"} · ${language.toUpperCase()}`;
      return add(
        newCvRow({
          ...{ id, userId, name, language, targetRoleId, now },
          content: emptyCvContent(language, headline),
        }),
      );
    },

    /**
     * A full copy with another name, role or language (ADR 0026). Its text is copied as it is: only a
     * headline that is still the role's name follows. A CV that can't be read isn't copied.
     */
    clone: async (
      input: CvCopy,
    ): Promise<Result<NewlyMade, "not_found" | "invalid_input" | "cap_reached">> => {
      if (!can(actor.role, "cv:clone")) return fail("not_found");
      const { name, language, targetRoleId } = input;
      const [original] = await db.select().from(cv).where(ownCv(userId, input.id));
      if (!original) return fail("not_found");
      const parsed = parseCvContent(original.content, original.contentSchemaVersion);
      const label = await roleLabel(db, targetRoleId, language);
      if (!parsed.ok || (targetRoleId !== null && label === null)) return fail("invalid_input");
      const isOtherLanguage = language !== original.language;
      const newHeadline =
        isOtherLanguage || targetRoleId !== original.targetRoleId
          ? await followRole(db, original, label)
          : undefined;
      const { content } = parsed;
      if (newHeadline !== undefined) content.basics.headline = newHeadline;
      const id = ids.new();
      const row = newCvRow({
        ...{ id, userId, name, language, targetRoleId, content },
        now: new Date(clock.now()),
      });
      const { template, templateOptions } = original;
      return add(
        {
          ...{ ...row, template, templateOptions },
          ...{ clonedFromCvId: original.id, needsTranslation: isOtherLanguage },
        },
        (condition) => [
          db.insert(cvSkill).select(
            sql`select ${id}, ${cvSkill.skillId}, ${cvSkill.years}, ${cvSkill.level} from ${cvSkill}
              where ${cvSkill.cvId} = ${original.id} and ${condition}`,
          ),
        ],
      );
    },

    update: async (changes: Parameters<typeof updateCv>[2]) =>
      mayManage ? updateCv(deps, userId, changes) : fail("not_found"),

    /** Deleting the active CV hands over to another one, and says which (ADR 0026). */
    delete: async ({
      id,
    }: {
      id: string;
    }): Promise<Result<{ newActive: string | null }, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const isSameLanguage = sql`${cv.language} = (select gone.language from ${cv} as gone where gone.id = ${id})`;
      const successor = db
        .select({ id: cv.id })
        .from(cv)
        .where(and(eq(cv.userId, userId), ne(cv.id, id)))
        .orderBy(desc(isSameLanguage), desc(cv.updatedAt), desc(cv.createdAt), asc(cv.id))
        .limit(1);
      const [handedOver, deleted, [active]] = await db.batch([
        handOverActiveCv(db, {
          userId,
          cvId: id,
          successor: sql`${successor}`,
          now: new Date(clock.now()),
        }),
        db.delete(cv).where(ownCv(userId, id)),
        db
          .select({ name: cv.name })
          .from(cv)
          .where(eq(cv.id, activeCvIdOf(userId))),
      ]);
      if (deleted.meta.changes === 0) return fail("not_found");
      return ok({ newActive: handedOver.meta.changes > 0 ? (active?.name ?? null) : null });
    },

    setActive: async ({ id }: { id: string }): Promise<Result<void, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const condition = exists(db.select({ id: cv.id }).from(cv).where(ownCv(userId, id)));
      const { meta } = await activateCv(db, {
        userId,
        cvId: id,
        condition,
        now: new Date(clock.now()),
      });
      return meta.changes === 1 ? ok(undefined) : fail("not_found");
    },
  };
};
