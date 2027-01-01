import { role, skill, skillAlias, type SKILL_CATEGORIES } from "@jobdash/db/schema/skills";
import { asc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import { italianLabel, type Label } from "../labels";
import { fail, ok, type Result } from "../result";

export type SkillOption = {
  id: number;
  label: Label;
  /** Its other names, to find it by. */
  aliases: string[];
  category: (typeof SKILL_CATEGORIES)[number];
  isLanguage: boolean;
};
export type RoleOption = { id: number; label: Label };

const aliasesSchema = z.array(z.string());

export const createSkills = ({ db }: Deps, actor: Actor) => ({
  /** Everything a CV can name: the skills and the roles that aren't retired. */
  options: async (): Promise<
    Result<{ skills: SkillOption[]; roles: RoleOption[] }, "not_found">
  > => {
    if (!can(actor.role, "cv:manage")) return fail("not_found");
    const [skills, roles] = await db.batch([
      db
        .select({
          id: skill.id,
          label: { en: skill.labelEn, it: italianLabel(skill) },
          aliases: sql<string>`json_group_array(${skillAlias.alias})
            filter (where ${skillAlias.alias} not in (${skill.labelEn}, ${italianLabel(skill)}))`,
          category: skill.category,
          isLanguage: sql<number>`${skill.category} = 'spoken_language'`.mapWith(Boolean),
        })
        .from(skill)
        .leftJoin(skillAlias, eq(skillAlias.skillId, skill.id))
        .where(isNull(skill.retiredAt))
        .groupBy(skill.id)
        .orderBy(asc(sql`${skill.labelEn} collate nocase`)),
      db
        .select({ id: role.id, label: { en: role.labelEn, it: italianLabel(role) } })
        .from(role)
        .where(isNull(role.retiredAt))
        .orderBy(asc(sql`${role.labelEn} collate nocase`)),
    ]);
    return ok({
      skills: skills.map((one) => ({
        ...one,
        aliases: aliasesSchema.parse(JSON.parse(one.aliases)),
      })),
      roles,
    });
  },
});
