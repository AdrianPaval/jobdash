import { and, not, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { startPreferences } from "../account/active-cv";
import { releaseUnusedCopies } from "../applications/sent";
import { deleteApplicationsOf, hasApplications, insertSavedJobs } from "../applications/saved-jobs";
import type { Deps } from "../create-core";
import type { CvLanguage } from "../cv/content";
import { cvExists, deleteCvsOf, hasCvs, insertWholeCv, newCvRow } from "../cv/whole-cv";
import { bestMatches } from "../jobs/best-matches";
import { findBySlugs } from "../skills/by-slug";
import { isGuest, markSeeded } from "../users/sandbox-state";
import { PERSONA, personaContent, SAVED_JOBS, SEED_VERSION } from "./persona";

/** Whether someone has neither a CV nor a saved job. */
const isEmptyAccount = ({ db }: Pick<Deps, "db">, userId: string) =>
  sql`(${and(not(hasCvs(db, userId)), not(hasApplications(db, userId)))})`;

export async function readIsEmpty(deps: Pick<Deps, "db">, userId: string) {
  const isEmpty = sql<number>`${isEmptyAccount(deps, userId)}`.mapWith(Boolean);
  const [found] = await deps.db.select({ isEmpty }).from(sql`(select 1)`);
  return found?.isEmpty === true;
}

/**
 * Writes the demo persona into the account of a guest who has nothing yet (ADR 0023): all of it, or
 * nothing. To anyone else it does nothing and returns false. With `replace`, the guest's CVs and
 * applications go first, in the same batch. Of the two CVs, the one in `lang` is active.
 */
export async function seedSandbox(
  deps: Deps,
  userId: string,
  { lang, replace = false }: { lang: CvLanguage; replace?: boolean },
): Promise<boolean> {
  const { db, clock, ids } = deps;
  const found = await findBySlugs(db, {
    skills: PERSONA.skills.map(({ slug }) => slug),
    role: PERSONA.roleSlug,
  });
  const missing = PERSONA.skills
    .map(({ slug }) => slug)
    .filter((slug) => !found.skillIds.has(slug));
  if (!found.role) missing.push(PERSONA.roleSlug);
  if (missing.length > 0)
    console.error(`The demo persona goes without what this database lacks: ${missing.join(", ")}`);
  const skills = PERSONA.skills.flatMap(({ slug, years, level = null }) => {
    const skillId = found.skillIds.get(slug);
    return skillId === undefined ? [] : [{ skillId, years, level }];
  });
  const jobIds = await bestMatches(db, skills, SAVED_JOBS);

  const now = new Date(clock.now());
  const cvIds = { en: ids.new(), it: ids.new() };
  const rowOf = (language: CvLanguage) =>
    newCvRow({
      ...{ id: cvIds[language], userId, name: PERSONA.cvNames[language], language, now },
      targetRoleId: found.role?.id ?? null,
      content: personaContent(language, {
        ...{ now, skillIds: found.skillIds },
        roleLabel: found.role?.label ?? null,
      }),
    });
  const savedJobs = [
    ...jobIds.map((jobId) => ({ id: ids.new(), jobId })),
    ...PERSONA.externalJobs.map((external) => ({ id: ids.new(), external })),
  ].slice(0, SAVED_JOBS);

  const guest = isGuest(db, userId);
  // Everything after the CV goes in only if the CV did.
  const condition = cvExists(db, cvIds.en);
  const [insertCv, insertSkills] = insertWholeCv(
    db,
    rowOf("en"),
    skills,
    sql`${guest} and ${isEmptyAccount(deps, userId)}`,
  );
  const rest: BatchItem<"sqlite">[] = [
    insertSkills,
    // A finished translation, so it brings no notice.
    ...insertWholeCv(db, { ...rowOf("it"), clonedFromCvId: cvIds.en }, skills, condition),
    startPreferences(db, { userId, cvId: cvIds[lang], condition, now }),
    ...insertSavedJobs(db, { userId, jobs: savedJobs, condition, now }),
    markSeeded(db, userId, SEED_VERSION, condition),
  ];
  if (!replace) return (await db.batch([insertCv, ...rest]))[0].meta.changes === 1;
  const [, , , seeded] = await db.batch([
    deleteApplicationsOf(db, userId, guest),
    releaseUnusedCopies(db, userId),
    deleteCvsOf(db, userId, guest),
    insertCv,
    ...rest,
  ]);
  return seeded.meta.changes === 1;
}
