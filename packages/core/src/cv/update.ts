import type { Db } from "@jobdash/db/client";
import { cv, cvSkill } from "@jobdash/db/schema/cv";
import { skill } from "@jobdash/db/schema/skills";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { Deps } from "../create-core";
import { inList } from "../in-list";
import { fail, ok, type Result } from "../result";
import {
  CV_CONTENT_VERSION,
  CvContent,
  keepTags,
  logDamage,
  parseCvContent,
  type CvLanguage,
} from "./content";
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
  /** Only there when this save put the translate notice away. */
  needsTranslation?: false;
};

/** Saves what changed on the CV's page: its settings, its text and its skills, each on its own. */
export async function updateCv(
  { db, clock }: Deps,
  userId: string,
  changes: CvChanges,
): Promise<Result<SavedCv, "not_found" | "invalid_input" | "skill_cap_reached" | "cv_too_big">> {
  const { id, name, language, targetRoleId, text, setSkills = [], removeSkills = [] } = changes;
  const { template, templateOptions, needsTranslation } = changes;
  const skills = [...new Map(setSkills.map((one) => [one.skillId, one])).values()];
  const removed = new Set(removeSkills);
  // Tagging an entry with a skill that the CV lacks adds it. Removing a skill takes its tags along.
  const tags = tagsIn(text).filter((skillId) => !removed.has(skillId));
  for (let tries = 0; tries < TRIES; tries++) {
    const [[stored], before] = await db.batch([
      db.select().from(cv).where(ownCv(userId, id)),
      db.select({ skillId: cvSkill.skillId }).from(cvSkill).where(eq(cvSkill.cvId, id)),
    ]);
    if (!stored) return fail("not_found");
    const settings: Settings = {
      language: language ?? stored.language,
      targetRoleId: targetRoleId === undefined ? stored.targetRoleId : targetRoleId,
    };
    const headline = await roleLabel(db, settings.targetRoleId, settings.language);
    if (settings.targetRoleId !== null && headline === null) return fail("invalid_input");
    if (!(await areAllowed(db, id, skills, tags))) return fail("invalid_input");
    const onCv = new Set([
      ...before.map(({ skillId }) => skillId).filter((skillId) => !removed.has(skillId)),
      ...skills.map(({ skillId }) => skillId),
      ...tags,
    ]);
    if (onCv.size > Math.max(MAX_CV_SKILLS, before.length)) return fail("skill_cap_reached");

    const changesSettings =
      settings.language !== stored.language || settings.targetRoleId !== stored.targetRoleId;
    const newHeadline = changesSettings ? await followRole(db, stored, headline) : undefined;
    const written = { ...(newHeadline !== undefined && { headline: newHeadline }), ...text };
    const isWritten = Object.keys(written).length > 0;
    const next = isWritten || removed.size > 0 ? write(stored, written, onCv) : null;
    // Content that can't be read has no tags to take away, and its skills can still change.
    if (isWritten && next && !next.ok) return next;
    const content = next?.ok ? next.value : undefined;
    const endsTranslation =
      stored.needsTranslation &&
      (needsTranslation === false || (content !== undefined && hasNewWords(stored, content, text)));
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
          ...(template !== undefined && { template }),
          ...(templateOptions && { templateOptions: JSON.stringify(templateOptions) }),
          ...(endsTranslation && { needsTranslation: false }),
          ...(content && { content, contentSchemaVersion: CV_CONTENT_VERSION }),
          updatedAt: new Date(clock.now()),
        })
        .where(and(ownCv(userId, id), changesSettings || content ? isUnchanged : undefined)),
      db
        .delete(cvSkill)
        .where(and(eq(cvSkill.cvId, id), inArray(cvSkill.skillId, inList(removeSkills)))),
      saveSkills(db, id, skills),
      addTagged(db, id, tags),
    ]);
    if (saved.meta.changes === 0) continue;
    if (added.meta.changes < skills.length) return fail("skill_cap_reached");
    const followed = newHeadline !== undefined && text?.headline === undefined;
    return ok({
      ...(followed && { newHeadline }),
      ...(endsTranslation && { needsTranslation: false }),
    });
  }
  throw new Error("The CV kept changing while it was saved");
}

/**
 * The role's name as the new headline, as long as the headline is still the old one's name or empty
 * (ADR 0026). Undefined when it stays: the user wrote it, or the content can't be read.
 */
export async function followRole(db: Db, stored: Stored, headline: string | null) {
  const parsed = parseCvContent(stored.content, stored.contentSchemaVersion);
  if (!parsed.ok) {
    logDamage(parsed.issue);
    return undefined;
  }
  const { headline: now } = parsed.content.basics;
  const isWritten =
    now !== null && now !== (await roleLabel(db, stored.targetRoleId, stored.language));
  return isWritten || now === headline ? undefined : headline;
}

/** Whether the user wrote something. Tags, the consent line and a headline that followed the role don't count. */
function hasNewWords(stored: Stored, next: string, text: CvText | undefined) {
  const wordsOf = (content: string, version: number) => {
    const parsed = parseCvContent(content, version);
    return JSON.stringify(parsed.ok && parsed.content, (key, value: unknown) =>
      key === "skillIds" ||
      key === "privacyConsent" ||
      (key === "headline" && text?.headline === undefined)
        ? undefined
        : value,
    );
  };
  return wordsOf(stored.content, stored.contentSchemaVersion) !== wordsOf(next, CV_CONTENT_VERSION);
}

const tagsIn = ({ experience = [], projects = [] }: CvText = {}) => [
  ...new Set([...experience, ...projects].flatMap(({ skillIds = [] }) => skillIds)),
];

/** The content with these texts in it, and with no tag that isn't on the CV. */
function write(
  stored: Stored,
  text: CvText,
  onCv: ReadonlySet<number>,
): Result<string, "invalid_input" | "cv_too_big"> {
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
  return success ? ok(JSON.stringify(keepTags(data, onCv))) : fail("cv_too_big");
}

/** A page from before the tags sends none, so an entry keeps those it has. */
function withTags<Entry extends { id: string; skillIds?: number[] | undefined }>(
  entries: Entry[],
  before: { id: string; skillIds: number[] }[],
) {
  const tags = new Map(before.map(({ id, skillIds }) => [id, skillIds]));
  return entries.map((entry) => ({
    ...entry,
    skillIds: entry.skillIds ?? tags.get(entry.id) ?? [],
  }));
}

/** Every skill exists, a retired one was on the CV before, and only languages have a level, and no tag. */
async function areAllowed(db: Db, cvId: string, skills: CvSkillInput[], tags: number[]) {
  const ids = [...new Set([...skills.map(({ skillId }) => skillId), ...tags])];
  if (ids.length === 0) return true;
  const found = await db
    .select({
      id: skill.id,
      category: skill.category,
      isRetired: sql<number>`${skill.retiredAt} is not null`.mapWith(Boolean),
      isOnCv: isNotNull(cvSkill.cvId).mapWith(Boolean),
    })
    .from(skill)
    .leftJoin(cvSkill, and(eq(cvSkill.skillId, skill.id), eq(cvSkill.cvId, cvId)))
    .where(inArray(skill.id, inList(ids)));
  const byId = new Map(found.map((one) => [one.id, one]));
  const isLanguage = (id: number) => byId.get(id)?.category === "spoken_language";
  return (
    ids.every((id) => {
      const known = byId.get(id);
      return known !== undefined && (!known.isRetired || known.isOnCv);
    }) &&
    skills.every(({ skillId, level }) => level === null || isLanguage(skillId)) &&
    !tags.some(isLanguage)
  );
}

/** Changes the skills that are on the CV. The new ones go in only if they all fit under the limit. */
const saveSkills = (db: Db, cvId: string, skills: CvSkillInput[]) =>
  insertSkills(db, cvId, skills).onConflictDoUpdate({
    target: [cvSkill.cvId, cvSkill.skillId],
    set: { years: sql`excluded.years`, level: sql`excluded.level` },
  });

/** Puts tagged skills on the CV. One that is there already keeps its years. */
const addTagged = (db: Db, cvId: string, tags: number[]) =>
  insertSkills(
    db,
    cvId,
    tags.map((skillId) => ({ skillId, years: null, level: null })),
  ).onConflictDoNothing();

function insertSkills(db: Db, cvId: string, skills: CvSkillInput[]) {
  const rows = JSON.stringify(skills);
  const isOnCv = sql`value ->> 'skillId' in (select ${cvSkill.skillId} from ${cvSkill} where ${cvSkill.cvId} = ${cvId})`;
  const fits = sql`(select count(*) from ${cvSkill} where ${cvSkill.cvId} = ${cvId})
    + (select count(*) from json_each(${rows}) where not ${isOnCv}) <= ${MAX_CV_SKILLS}`;
  return db.insert(cvSkill).select(
    sql`select ${cvId}, value ->> 'skillId', value ->> 'years', value ->> 'level' from json_each(${rows})
        where exists (select 1 from ${cv} where ${cv.id} = ${cvId}) and (${isOnCv} or ${fits})`,
  );
}
