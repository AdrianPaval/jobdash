import type { Db } from "@jobdash/db/client";
import { cv } from "@jobdash/db/schema/cv";
import { role } from "@jobdash/db/schema/skills";
import { and, eq } from "drizzle-orm";
import { italianLabel } from "../labels";
import type { CvLanguage } from "./content";

/** Every query for one CV asks for its owner too. */
export const ownCv = (userId: string, id: string) => and(eq(cv.id, id), eq(cv.userId, userId));

/** What a role is called in a CV's language. Null for no role, and for one that doesn't exist. */
export async function roleLabel(db: Db, roleId: number | null, language: CvLanguage) {
  if (roleId === null) return null;
  const [found] = await db
    .select({ en: role.labelEn, it: italianLabel(role) })
    .from(role)
    .where(eq(role.id, roleId));
  return found?.[language] ?? null;
}
