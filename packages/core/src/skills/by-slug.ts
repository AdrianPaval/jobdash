import type { Db } from "@jobdash/db/client";
import { role, skill } from "@jobdash/db/schema/skills";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { inList } from "../in-list";
import { italianLabel } from "../labels";

/** The curated skills and a role in this database, without those that are retired or unknown. */
export async function findBySlugs(db: Db, slugs: { skills: string[]; role: string }) {
  const [skills, [foundRole]] = await db.batch([
    db
      .select({
        ...{ id: skill.id, slug: skill.slug, category: skill.category },
        ...{ en: skill.labelEn, it: italianLabel(skill).as("skill_it") },
      })
      .from(skill)
      .where(and(inArray(skill.slug, inList(slugs.skills)), isNull(skill.retiredAt))),
    db
      .select({ id: role.id, en: role.labelEn, it: italianLabel(role).as("role_it") })
      .from(role)
      .where(and(eq(role.slug, slugs.role), isNull(role.retiredAt))),
  ]);
  return { skills: new Map(skills.map((one) => [one.slug, one])), role: foundRole ?? null };
}
