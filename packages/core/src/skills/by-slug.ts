import type { Db } from "@jobdash/db/client";
import { role, skill } from "@jobdash/db/schema/skills";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { inList } from "../in-list";

/** The IDs of curated skills and of a role in this database, without those that are retired or unknown. */
export async function findBySlugs(db: Db, slugs: { skills: string[]; role: string }) {
  const [skills, [foundRole]] = await db.batch([
    db
      .select({ slug: skill.slug, id: skill.id })
      .from(skill)
      .where(and(inArray(skill.slug, inList(slugs.skills)), isNull(skill.retiredAt))),
    db
      .select({ id: role.id, label: role.labelEn })
      .from(role)
      .where(and(eq(role.slug, slugs.role), isNull(role.retiredAt))),
  ]);
  return { skillIds: new Map(skills.map(({ slug, id }) => [slug, id])), role: foundRole ?? null };
}
