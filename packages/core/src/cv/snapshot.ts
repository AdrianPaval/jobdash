import type { Db } from "@jobdash/db/client";
import { cv, cvSkill, cvSnapshot, LANGUAGE_LEVELS } from "@jobdash/db/schema/cv";
import { role, skill, SKILL_CATEGORIES } from "@jobdash/db/schema/skills";
import { and, asc, eq, exists, not, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { z } from "zod";
import { insertIf } from "../insert-capped";
import { italianLabel } from "../labels";
import { fail, ok, type Result } from "../result";
import { CV_CONTENT_VERSION, keepTags, parseCvContent } from "./content";
import type { Cv, CvSkill } from "./index";
import { ownCv } from "./own-cv";
import { DEFAULT_TEMPLATE_OPTIONS, readTemplateOptions } from "./template-options";

/** A CV as it is now, ready to be kept: everything it prints, and nothing that points elsewhere. */
export type FrozenCv = {
  cvId: string;
  values: Pick<
    typeof cvSnapshot.$inferSelect,
    | "cvName"
    | "language"
    | "targetRole"
    | "template"
    | "templateOptions"
    | "content"
    | "contentSchemaVersion"
    | "skills"
    | "contentHash"
  >;
};

async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Reads one of a user's CVs to keep a copy of it. One that can't be read can't have been sent. `demand`
 * is the skills in the order the market asks for them, which is the order they print in.
 */
export async function freezeCv(
  db: Db,
  userId: string,
  cvId: string,
  demand: number[],
): Promise<Result<FrozenCv, "not_found" | "invalid_input">> {
  const [[found], skills] = await db.batch([
    db
      .select({ cv, roleEn: role.labelEn, roleIt: italianLabel(role).as("role_it") })
      .from(cv)
      .leftJoin(role, eq(role.id, cv.targetRoleId))
      .where(ownCv(userId, cvId)),
    db
      .select({
        skillId: skill.id,
        slug: skill.slug,
        en: skill.labelEn,
        it: italianLabel(skill).as("skill_it"),
        category: skill.category,
        years: cvSkill.years,
        level: cvSkill.level,
      })
      .from(cvSkill)
      .innerJoin(cv, eq(cv.id, cvSkill.cvId))
      .innerJoin(skill, eq(skill.id, cvSkill.skillId))
      .where(ownCv(userId, cvId))
      .orderBy(asc(skill.id)),
  ]);
  if (!found) return fail("not_found");
  const { roleEn: en, roleIt: it } = found;
  const frozen = await toFrozen(found.cv, en === null ? null : { en, it }, skills, demand);
  return frozen ? ok(frozen) : fail("invalid_input");
}

/** A skill of a CV with its names. */
export type NamedSkill = Pick<CvSkill, "skillId" | "category" | "years" | "level"> & {
  slug: string;
  en: string;
  it: string;
};

/**
 * The same for a CV at hand, as in the batch that also writes it. `skills` come in the order of their
 * IDs. Null when the CV can't be read.
 */
export async function toFrozen(
  row: typeof cv.$inferSelect,
  role: { en: string; it: string } | null,
  skills: NamedSkill[],
  demand: number[] = [],
): Promise<FrozenCv | null> {
  const { name, language, targetRoleId, template, templateOptions } = row;
  const parsed = parseCvContent(row.content, row.contentSchemaVersion);
  if (!parsed.ok) return null;
  const onCv = new Set(skills.map(({ skillId }) => skillId));
  const label = role && role[language];
  const kept = skills.map(({ en, it, skillId, slug, category, years, level }) => ({
    ...{ skillId, slug, label: language === "it" ? it : en, category, years, level },
  }));
  // Always in this order, so that an unchanged CV has the same hash.
  const values = {
    cvName: name,
    language,
    targetRole: targetRoleId === null ? null : JSON.stringify({ roleId: targetRoleId, label }),
    template,
    templateOptions,
    content: JSON.stringify(keepTags(parsed.content, onCv)),
    contentSchemaVersion: CV_CONTENT_VERSION,
    skills: JSON.stringify(kept),
  };
  // The market moves every day and the CV doesn't, so the order isn't in the hash.
  const contentHash = await sha256(JSON.stringify(values));
  const ranked = kept.map((one) => {
    const index = demand.indexOf(one.skillId);
    return index === -1 ? one : { ...one, rank: index + 1 };
  });
  return { cvId: row.id, values: { ...values, skills: JSON.stringify(ranked), contentHash } };
}

export const isOwnCv = (db: Db, userId: string, cvId: string) =>
  exists(db.select({ id: cv.id }).from(cv).where(ownCv(userId, cvId)));

/**
 * For the batch that marks an application as sent: the copy, unless the same one is there already, and
 * the ID of whichever it is (ADR 0026).
 */
export function keepCopy(
  db: Db,
  {
    id,
    userId,
    frozen: { cvId, values },
    condition,
    now,
  }: { id: string; userId: string; frozen: FrozenCv; condition: SQL; now: Date },
) {
  const isThisOne = and(
    eq(cvSnapshot.userId, userId),
    eq(cvSnapshot.cvId, cvId),
    eq(cvSnapshot.contentHash, values.contentHash),
  );
  return {
    insert: insertIf(
      db,
      cvSnapshot,
      { id, userId, cvId, ...values, createdAt: now },
      condition,
    ).onConflictDoNothing({
      target: [cvSnapshot.userId, cvSnapshot.cvId, cvSnapshot.contentHash],
    }),
    id: sql`(${db.select({ id: cvSnapshot.id }).from(cvSnapshot).where(isThisOne)})`,
  };
}

/**
 * For a batch in which applications let go of their copies, after they did: the copies that none of them
 * uses any more. `core/applications` says which are in use, because it owns the link.
 */
export const releaseCopies = (db: Db, userId: string, isUsed: (id: SQLWrapper) => SQL) =>
  db.delete(cvSnapshot).where(and(eq(cvSnapshot.userId, userId), not(isUsed(cvSnapshot.id))));

/** What an application says about the CV that was sent. `ids` is a subquery. */
export const copiesOf = (db: Db, userId: string, ids: SQLWrapper) =>
  db
    .select({
      ...{ id: cvSnapshot.id, cvId: cvSnapshot.cvId },
      ...{ name: cvSnapshot.cvName, language: cvSnapshot.language },
    })
    .from(cvSnapshot)
    .where(and(eq(cvSnapshot.userId, userId), sql`${cvSnapshot.id} in ${ids}`));

const FrozenSkills = z.array(
  z.object({
    skillId: z.number(),
    slug: z.string(),
    label: z.string(),
    category: z.enum(SKILL_CATEGORIES),
    years: z.number().nullable(),
    level: z.enum(LANGUAGE_LEVELS).nullable(),
    /** Its place in the order of demand. Copies from before 2027-01-02 have none. */
    rank: z.number().optional(),
  }),
);
const FrozenRole = z.object({ label: z.string() });

/** What is stored as JSON, or null when it can't be read: one bad copy must not stop the rest. */
function readStored<T>(schema: z.ZodType<T>, stored: string | null): T | null {
  try {
    return schema.parse(JSON.parse(stored ?? "null"));
  } catch {
    return null;
  }
}

export const readFrozen = (row: typeof cvSnapshot.$inferSelect) => ({
  skills: readStored(FrozenSkills, row.skills),
  role: readStored(FrozenRole, row.targetRole)?.label ?? null,
});

/** A copy of a CV as it was sent. */
export type SentCv = Pick<Cv, "name" | "language" | "template" | "templateOptions" | "content"> & {
  /** In the CV's language. */
  role: string | null;
  skills: (CvSkill & { rank: number | null })[];
  /** The CV it was copied from, as it is now. Null once that was deleted. */
  current: { id: string; name: string } | null;
};

/** The copy to show. `content` is null when it can't be read. `id` is a subquery. */
export async function readCopy(db: Db, userId: string, id: SQLWrapper): Promise<SentCv | null> {
  const [found] = await db
    .select({ copy: cvSnapshot, currentName: cv.name })
    .from(cvSnapshot)
    .leftJoin(cv, eq(cv.id, cvSnapshot.cvId))
    .where(and(eq(cvSnapshot.userId, userId), sql`${cvSnapshot.id} = ${id}`));
  if (!found) return null;
  const { copy, currentName } = found;
  const { skills, role } = readFrozen(copy);
  const parsed = parseCvContent(copy.content, copy.contentSchemaVersion);
  return {
    name: copy.cvName,
    language: copy.language,
    role,
    template: copy.template,
    templateOptions: readTemplateOptions(copy.templateOptions) ?? DEFAULT_TEMPLATE_OPTIONS,
    content: parsed.ok && skills ? parsed.content : null,
    skills: (skills ?? []).map(({ skillId, label, category, years, level, rank }) => ({
      ...{ skillId, category, years, level, rank: rank ?? null },
      label: { en: label, it: label },
      isLanguage: category === "spoken_language",
      isRetired: false,
    })),
    current: copy.cvId && currentName !== null ? { id: copy.cvId, name: currentName } : null,
  };
}
