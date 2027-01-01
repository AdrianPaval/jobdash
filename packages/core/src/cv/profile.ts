import type { Db } from "@jobdash/db/client";
import { cv, cvSkill } from "@jobdash/db/schema/cv";
import { and, asc, eq, type SQL } from "drizzle-orm";
import { activeCvIdOf } from "../account/active-cv";
import type { CvLanguage } from "./content";
import { ownCv } from "./own-cv";

/** What other modules get to know of a CV (ADR 0026). They never read its tables. */
export type CvProfile = {
  cvId: string;
  name: string;
  language: CvLanguage;
  targetRoleId: number | null;
  skills: { skillId: number; years: number | null }[];
};

/** The CV that a user's jobs are matched against. Null when they have none, or none is active. */
export const readActiveProfile = (db: Db, userId: string) =>
  readOne(db, and(eq(cv.id, activeCvIdOf(userId)), eq(cv.userId, userId)));

/** One of a user's CVs. Null when they have no such CV. */
export const readProfile = (db: Db, userId: string, cvId: string) =>
  readOne(db, ownCv(userId, cvId));

async function readOne(db: Db, isWanted: SQL | undefined): Promise<CvProfile | null> {
  const [[found], skills] = await db.batch([
    db
      .select({
        cvId: cv.id,
        name: cv.name,
        language: cv.language,
        targetRoleId: cv.targetRoleId,
      })
      .from(cv)
      .where(isWanted),
    db
      .select({ skillId: cvSkill.skillId, years: cvSkill.years })
      .from(cvSkill)
      .innerJoin(cv, eq(cv.id, cvSkill.cvId))
      .where(isWanted)
      .orderBy(asc(cvSkill.skillId)),
  ]);
  return found ? { ...found, skills } : null;
}
