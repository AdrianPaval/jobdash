import type { Db } from "@jobdash/db/client";
import { cv, cvSkill } from "@jobdash/db/schema/cv";
import { skill } from "@jobdash/db/schema/skills";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { Deps } from "../create-core";
import { inList } from "../in-list";
import { fail, ok, type Result } from "../result";
import { CV_CONTENT_VERSION, CvContent, parseCvContent, type CvLanguage } from "./content";
import { MAX_CV_SKILLS } from "./limits";
import { ownCv, roleLabel } from "./own-cv";
import type { CvChanges, CvSkillInput, CvText } from "./schemas";

type Stored = typeof cv.$inferSelect;
type Settings = { language: CvLanguage; targetRoleId: number | null };

/** Only another tab of the same user can get in between, so one more try is nearly always enough. */
const TRIES = 5;

/** What the page has to know after a save. */
export type SavedCv = {
  /** Only there when a new role or language changed the headline. */
  newHeadline?: string | null;
};

/** Saves what changed on the CV's page: its settings, its text and its skills, each on its own. */
export async function updateCv(
  { db, clock }: Deps,
  userId: string,
  { id, name, language, targetRoleId, text, setSkills = [], removeSkills = [] }: CvChanges,
): Promise<Result<SavedCv, "not_found" | "invalid_input" | "skill_cap_reached" | "cv_too_big">> {
  const skills = [...new Map(setSkills.map((one) => [one.skillId, one])).values()];
  for (let tries = 0; tries < TRIES; tries++) {
    const [stored] = await db.select().from(cv).where(ownCv(userId, id));
    if (!stored) return fail("not_found");
    const settings: Settings = {
      language: language ?? stored.language,
      targetRoleId: targetRoleId === undefined ? stored.targetRoleId : targetRoleId,
    };
    const headline = await roleLabel(db, settings.targetRoleId, settings.language);
    if (settings.targetRoleId !== null && headline === null) return fail("invalid_input");
    if (!(await areAllowed(db, id, skills))) return fail("invalid_input");

    const changesSettings =
      settings.language !== stored.language || settings.targetRoleId !== stored.targetRoleId;
    const newHeadline = changesSettings ? await followRole(db, stored, headline) : undefined;
    const written = { ...(newHeadline !== undefined && { headline: newHeadline }), ...text };
    const isWritten = Object.keys(written).length > 0;
    const next = isWritten ? write(stored, written) : null;
    if (next && !next.ok) return next;
    const content = next?.value;
    // The new content was worked out from these, so they must still be the same.
    const isUnchanged = and(
      eq(cv.content, stored.content),
      eq(cv.language, stored.language),
      sql`${cv.targetRoleId} is ${stored.targetRoleId}`,
    );
    const [saved, , added] = await db.batch([
      db
        .update(cv)
        .set({
          ...(name !== undefined && { name }),
          ...(changesSettings && settings),
          ...(content && { content, contentSchemaVersion: CV_CONTENT_VERSION }),
          updatedAt: new Date(clock.now()),
        })
        .where(and(ownCv(userId, id), changesSettings || isWritten ? isUnchanged : undefined)),
      db
        .delete(cvSkill)
        .where(and(eq(cvSkill.cvId, id), inArray(cvSkill.skillId, inList(removeSkills)))),
      saveSkills(db, id, skills),
    ]);
    if (saved.meta.changes === 0) continue;
    if (added.meta.changes < skills.length) return fail("skill_cap_reached");
    const followed = newHeadline !== undefined && text?.headline === undefined;
    return ok(followed ? { newHeadline } : {});
  }
  throw new Error("The CV kept changing while it was saved");
}

/**
 * The role's name as the new headline, as long as the headline is still the old one's name or empty
 * (ADR 0026). Undefined when it stays: the user wrote it, or the content can't be read.
 */
async function followRole(db: Db, stored: Stored, headline: string | null) {
  const parsed = parseCvContent(stored.content, stored.contentSchemaVersion);
  if (!parsed.ok) {
    console.error(`The content of a CV doesn't fit: ${parsed.issue.path.map(String).join(".")}`);
    return undefined;
  }
  const { headline: now } = parsed.content.basics;
  const isWritten =
    now !== null && now !== (await roleLabel(db, stored.targetRoleId, stored.language));
  return isWritten || now === headline ? undefined : headline;
}

/** The content with these texts in it. A page sends no tags, so an entry keeps those it has. */
function write(stored: Stored, text: CvText): Result<string, "invalid_input" | "cv_too_big"> {
  const parsed = parseCvContent(stored.content, stored.contentSchemaVersion);
  if (!parsed.ok) return fail("invalid_input");
  const { content } = parsed;
  const { fullName, headline, email, phone, city, links, ...sections } = text;
  const { experience, projects } = sections;
  const { success, data } = CvContent.safeParse({
    ...content,
    ...sections,
    ...(experience && { experience: withTags(experience, content.experience) }),
    ...(projects && { projects: withTags(projects, content.projects) }),
    basics: {
      ...content.basics,
      ...(fullName !== undefined && { fullName }),
      ...(headline !== undefined && { headline }),
      ...(email !== undefined && { email }),
      ...(phone !== undefined && { phone }),
      ...(links && { links }),
      ...(city !== undefined && { location: { ...content.basics.location, city } }),
    },
  });
  // Each field was checked on its way in, so only all of them together can be too much.
  return success ? ok(JSON.stringify(data)) : fail("cv_too_big");
}

function withTags<Entry extends { id: string }>(
  entries: Entry[],
  before: { id: string; skillIds: number[] }[],
) {
  const tags = new Map(before.map(({ id, skillIds }) => [id, skillIds]));
  return entries.map((entry) => ({ ...entry, skillIds: tags.get(entry.id) ?? [] }));
}

/** Every skill exists, a retired one was on the CV before, and only languages have a level. */
async function areAllowed(db: Db, cvId: string, skills: CvSkillInput[]) {
  if (skills.length === 0) return true;
  const found = await db
    .select({
      id: skill.id,
      category: skill.category,
      isRetired: sql<number>`${skill.retiredAt} is not null`.mapWith(Boolean),
      isOnCv: isNotNull(cvSkill.cvId).mapWith(Boolean),
    })
    .from(skill)
    .leftJoin(cvSkill, and(eq(cvSkill.skillId, skill.id), eq(cvSkill.cvId, cvId)))
    .where(inArray(skill.id, inList(skills.map(({ skillId }) => skillId))));
  const byId = new Map(found.map((one) => [one.id, one]));
  return skills.every(({ skillId, level }) => {
    const known = byId.get(skillId);
    if (!known || (known.isRetired && !known.isOnCv)) return false;
    return level === null || known.category === "spoken_language";
  });
}

/** Changes the skills that are on the CV. The new ones go in only if they all fit under the limit. */
function saveSkills(db: Db, cvId: string, skills: CvSkillInput[]) {
  const rows = JSON.stringify(skills);
  const isOnCv = sql`value ->> 'skillId' in (select ${cvSkill.skillId} from ${cvSkill} where ${cvSkill.cvId} = ${cvId})`;
  const fits = sql`(select count(*) from ${cvSkill} where ${cvSkill.cvId} = ${cvId})
    + (select count(*) from json_each(${rows}) where not ${isOnCv}) <= ${MAX_CV_SKILLS}`;
  return db
    .insert(cvSkill)
    .select(
      sql`select ${cvId}, value ->> 'skillId', value ->> 'years', value ->> 'level' from json_each(${rows})
        where exists (select 1 from ${cv} where ${cv.id} = ${cvId}) and (${isOnCv} or ${fits})`,
    )
    .onConflictDoUpdate({
      target: [cvSkill.cvId, cvSkill.skillId],
      set: { years: sql`excluded.years`, level: sql`excluded.level` },
    });
}
