import type { Db } from "@jobdash/db/client";
import { cv, cvSkill, cvSnapshot } from "@jobdash/db/schema/cv";
import { role, skill } from "@jobdash/db/schema/skills";
import { and, asc, eq, exists, not, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { insertIf } from "../insert-capped";
import { italianLabel } from "../labels";
import { fail, ok, type Result } from "../result";
import { CV_CONTENT_VERSION, keepTags, parseCvContent } from "./content";
import { ownCv } from "./own-cv";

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

/** Reads one of a user's CVs to keep a copy of it. One that can't be read can't have been sent. */
export async function freezeCv(
  db: Db,
  userId: string,
  cvId: string,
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
  const { name, language, targetRoleId, template, templateOptions } = found.cv;
  const parsed = parseCvContent(found.cv.content, found.cv.contentSchemaVersion);
  if (!parsed.ok) return fail("invalid_input");
  const onCv = new Set(skills.map(({ skillId }) => skillId));
  const label = language === "it" ? found.roleIt : found.roleEn;
  // Always in this order, so that an unchanged CV has the same hash.
  const values = {
    cvName: name,
    language,
    targetRole: targetRoleId === null ? null : JSON.stringify({ roleId: targetRoleId, label }),
    template,
    templateOptions,
    content: JSON.stringify(keepTags(parsed.content, onCv)),
    contentSchemaVersion: CV_CONTENT_VERSION,
    skills: JSON.stringify(
      skills.map(({ en, it, skillId, slug, category, years, level }) => ({
        ...{ skillId, slug, label: language === "it" ? it : en, category, years, level },
      })),
    ),
  };
  return ok({ cvId, values: { ...values, contentHash: await sha256(JSON.stringify(values)) } });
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
    .select({ id: cvSnapshot.id, name: cvSnapshot.cvName, language: cvSnapshot.language })
    .from(cvSnapshot)
    .where(and(eq(cvSnapshot.userId, userId), sql`${cvSnapshot.id} in ${ids}`));
