import type { Db } from "@jobdash/db/client";
import { appSetting } from "@jobdash/db/schema/settings";
import { role, roleAlias, skill, skillAlias } from "@jobdash/db/schema/skills";
import { eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { createDictionary } from "./match";

const TAXONOMY_SETTING = "taxonomy";
/** Which taxonomy the database holds, and the O*NET release its lists were checked against. */
const taxonomySettingSchema = z.object({ version: z.number().int(), onet: z.string() });

export async function taxonomyVersion(db: Db) {
  const [setting] = await db
    .select({ value: appSetting.value })
    .from(appSetting)
    .where(eq(appSetting.key, TAXONOMY_SETTING));
  if (!setting) throw new Error("The database has no taxonomy: its migrations are missing");
  return taxonomySettingSchema.parse(JSON.parse(setting.value)).version;
}

/** Every name the dictionary step looks for. Retired skills and roles aren't among them. */
export async function readDictionaries(db: Db) {
  const [skills, roles] = await db.batch([
    db
      .select({
        id: skill.id,
        category: skill.category,
        alias: skillAlias.alias,
        isAmbiguous: skillAlias.isAmbiguous,
      })
      .from(skillAlias)
      .innerJoin(skill, eq(skill.id, skillAlias.skillId))
      .where(isNull(skill.retiredAt)),
    db
      .select({ id: role.id, alias: roleAlias.alias })
      .from(roleAlias)
      .innerJoin(role, eq(role.id, roleAlias.roleId))
      .where(isNull(role.retiredAt)),
  ]);
  return {
    skills: createDictionary(skills),
    roles: createDictionary(roles),
    categories: new Map(skills.map(({ id, category }) => [id, category])),
  };
}
