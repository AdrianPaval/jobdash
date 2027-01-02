import type { Db } from "@jobdash/db/client";
import { cv, cvSkill } from "@jobdash/db/schema/cv";
import { and, eq, exists, sql, type SQL } from "drizzle-orm";
import { insertIf } from "../insert-capped";
import { CV_CONTENT_VERSION, type CvContent, type CvLanguage } from "./content";
import type { CvSkillInput } from "./schemas";
import { DEFAULT_TEMPLATE_OPTIONS } from "./template-options";

type NewCvValues = {
  id: string;
  userId: string;
  name: string;
  language: CvLanguage;
  targetRoleId: number | null;
  content: CvContent;
  now: Date;
};

/** A new CV with the default template. */
export const newCvRow = ({ content, now, ...values }: NewCvValues): typeof cv.$inferSelect => ({
  ...values,
  content: JSON.stringify(content),
  contentSchemaVersion: CV_CONTENT_VERSION,
  template: "letter",
  templateOptions: JSON.stringify(DEFAULT_TEMPLATE_OPTIONS),
  clonedFromCvId: null,
  needsTranslation: false,
  createdAt: now,
  updatedAt: now,
});

export const cvExists = (db: Db, id: string) =>
  exists(db.select({ id: cv.id }).from(cv).where(eq(cv.id, id)));

export const hasCvs = (db: Db, userId: string) =>
  exists(db.select({ id: cv.id }).from(cv).where(eq(cv.userId, userId)));

/** For `core/sandbox`'s batch: a CV if the condition holds, and its skills if the CV went in. */
export const insertWholeCv = (
  db: Db,
  row: typeof cv.$inferSelect,
  skills: CvSkillInput[],
  condition: SQL,
) =>
  [
    insertIf(db, cv, row, condition),
    db.insert(cvSkill).select(
      sql`select ${row.id}, value ->> 'skillId', value ->> 'years', value ->> 'level'
        from json_each(${JSON.stringify(skills)}) where ${cvExists(db, row.id)}`,
    ),
  ] as const;

export const deleteCvsOf = (db: Db, userId: string, condition: SQL) =>
  db.delete(cv).where(and(eq(cv.userId, userId), condition));
