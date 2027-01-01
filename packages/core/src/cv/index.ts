import { cv, cvSkill, type CV_TEMPLATES } from "@jobdash/db/schema/cv";
import { role, skill, type SKILL_CATEGORIES } from "@jobdash/db/schema/skills";
import { and, asc, desc, eq, exists, ne, sql } from "drizzle-orm";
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
import type { CvSkillInput, NewCv } from "./schemas";
import {
  DEFAULT_TEMPLATE_OPTIONS,
  readTemplateOptions,
  type CvTemplateOptions,
} from "./template-options";
import { updateCv } from "./update";
import { newCvRow } from "./whole-cv";

export type CvSummary = {
  id: string;
  name: string;
  language: CvLanguage;
  isActive: boolean;
  role: Label | null;
  skillCount: number;
  updatedAt: Date;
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
  /** Only there when it can't be read: all of it exactly as it is stored, and the first thing wrong. */
  damaged?: CvDamage & { stored: string };
};

/** Drizzle can't tell that a CV without a role has no labels either. */
const labelOrNone = (label: { en: string | null; it: string | null } | null) =>
  label?.en ? (label as Label) : null;

export const createCv = (deps: Deps, actor: Actor) => {
  const { db, clock, ids } = deps;
  const { userId } = actor;
  const mayManage = can(actor.role, "cv:manage");
  const isActive = sql<number>`${cv.id} is ${activeCvIdOf(userId)}`.mapWith(Boolean);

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
        })
        .from(cv)
        .leftJoin(role, eq(role.id, cv.targetRoleId))
        .where(eq(cv.userId, userId))
        .orderBy(desc(isActive), desc(cv.updatedAt), desc(cv.createdAt), asc(cv.id));
      const cvs = rows.map((row) => ({ ...row, role: labelOrNone(row.role) }));
      return ok({ cvs, cap: CV_CAPS[actor.role] });
    },

    get: async ({ id }: { id: string }): Promise<Result<Cv, "not_found">> => {
      if (!mayManage) return fail("not_found");
      const [[found], skills] = await db.batch([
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
            storedOptions: cv.templateOptions,
            stored: cv.content,
            version: cv.contentSchemaVersion,
          })
          .from(cv)
          .leftJoin(role, eq(role.id, cv.targetRoleId))
          .where(ownCv(userId, id)),
        db
          .select({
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
          .where(ownCv(userId, id))
          .orderBy(asc(skill.id)),
      ]);
      if (!found) return fail("not_found");
      const { stored, version, storedOptions, ...rest } = found;
      const parsed = parseCvContent(stored, version);
      const cvOf = {
        ...rest,
        role: labelOrNone(rest.role),
        skills,
        templateOptions: readTemplateOptions(storedOptions) ?? DEFAULT_TEMPLATE_OPTIONS,
      };
      if (parsed.ok) {
        const onCv = new Set(skills.map(({ skillId }) => skillId));
        return ok({ ...cvOf, content: keepTags(parsed.content, onCv) });
      }
      logDamage(parsed.issue);
      return ok({ ...cvOf, content: null, damaged: { ...parsed.issue, stored } });
    },

    /** The CVs whose text can't be read. Apart from `list`, which every page asks for: this reads all text. */
    listDamaged: async (): Promise<Result<string[], "not_found">> => {
      if (!mayManage) return fail("not_found");
      const rows = await db
        .select({ id: cv.id, stored: cv.content, version: cv.contentSchemaVersion })
        .from(cv)
        .where(eq(cv.userId, userId));
      return ok(
        rows
          .filter(({ stored, version }) => !parseCvContent(stored, version).ok)
          .map(({ id }) => id),
      );
    },

    /** The user's first CV is active at once. */
    create: async (
      input: NewCv,
    ): Promise<
      Result<
        { id: string; name: string; isActive: boolean },
        "not_found" | "invalid_input" | "cap_reached"
      >
    > => {
      if (!mayManage) return fail("not_found");
      const { language, targetRoleId } = input;
      const headline = await roleLabel(db, targetRoleId, language);
      if (targetRoleId !== null && headline === null) return fail("invalid_input");
      const id = ids.new();
      const now = new Date(clock.now());
      const name = input.name || `${headline ?? "CV"} · ${language.toUpperCase()}`;
      const made = await insertCapped(db, {
        table: cv,
        row: newCvRow({
          ...{ id, userId, name, language, targetRoleId, now },
          content: emptyCvContent(language, headline),
        }),
        countWhere: eq(cv.userId, userId),
        cap: CV_CAPS[actor.role],
        also: (condition) => [activateIfNone(db, { userId, cvId: id, condition, now })],
      });
      if (!made.ok) return made;
      const [active] = await db
        .select({ id: cv.id })
        .from(cv)
        .where(eq(cv.id, activeCvIdOf(userId)));
      return ok({ id, name, isActive: active?.id === id });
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
