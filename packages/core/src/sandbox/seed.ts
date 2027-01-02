import { and, not, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { startPreferences } from "../account/active-cv";
import { insertSeededApplications, type SeededApplication } from "../applications/seeded";
import { releaseUnusedCopies } from "../applications/sent";
import { deleteApplicationsOf, hasApplications, insertSavedJobs } from "../applications/saved-jobs";
import type { Deps } from "../create-core";
import type { CvLanguage } from "../cv/content";
import { keepCopy, toFrozen } from "../cv/snapshot";
import { cvExists, deleteCvsOf, hasCvs, insertWholeCv, newCvRow } from "../cv/whole-cv";
import { bestMatches } from "../jobs/best-matches";
import { addDays, romeDay } from "../rome-day";
import { findBySlugs } from "../skills/by-slug";
import { isGuest, markSeeded } from "../users/sandbox-state";
import { dayFrom, PERSONA, personaContent, SAVED_JOBS, SEED_VERSION, SENT_DEMOS } from "./persona";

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
 * applications go first, in the same batch. Of the two CVs, the one in `lang` is active, and the notes on
 * the applications are in it too.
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
  const missing = PERSONA.skills.map(({ slug }) => slug).filter((slug) => !found.skills.has(slug));
  if (!found.role) missing.push(PERSONA.roleSlug);
  if (missing.length > 0)
    console.error(`The demo persona goes without what this database lacks: ${missing.join(", ")}`);
  const named = PERSONA.skills.flatMap(({ slug, years, level = null }) => {
    const skill = found.skills.get(slug);
    if (!skill) return [];
    const { id: skillId, category, en, it } = skill;
    return [{ skillId, slug, category, en, it, years, level }];
  });
  const skills = named.map(({ skillId, years, level }) => ({ skillId, years, level }));
  const skillIds = new Map(named.map(({ slug, skillId }) => [slug, skillId]));
  // The best ones wait in Apply next. The one after them was sent.
  const matches = await bestMatches(db, skills, SAVED_JOBS + 1);
  const toSend = matches[SAVED_JOBS];

  const now = new Date(clock.now());
  const cvIds = { en: ids.new(), it: ids.new() };
  const rowOf = (language: CvLanguage) =>
    newCvRow({
      ...{ id: cvIds[language], userId, name: PERSONA.cvNames[language], language, now },
      targetRoleId: found.role?.id ?? null,
      content: personaContent(language, {
        ...{ now, skillIds },
        roleLabel: found.role?.en ?? null,
      }),
    });
  const savedJobs = [
    ...matches.map(({ id: jobId }) => ({ id: ids.new(), jobId })),
    ...PERSONA.externalJobs.map((external) => ({ id: ids.new(), external })),
  ].slice(0, SAVED_JOBS);

  const cvRows = { en: rowOf("en"), it: rowOf("it") };
  const byId = named.toSorted((a, b) => a.skillId - b.skillId);
  const frozen = {
    en: await toFrozen(cvRows.en, found.role, byId),
    it: await toFrozen(cvRows.it, found.role, byId),
  };
  if (!frozen.en || !frozen.it) throw new Error("The persona's CV can't be read");

  const guest = isGuest(db, userId);
  // Everything after the CV goes in only if the CV did.
  const condition = cvExists(db, cvIds.en);
  const copies = {
    en: keepCopy(db, { id: ids.new(), userId, frozen: frozen.en, condition, now }),
    it: keepCopy(db, { id: ids.new(), userId, frozen: frozen.it, condition, now }),
  };
  const today = romeDay(now);
  const sent: SeededApplication[] = SENT_DEMOS.map(
    ({ title, company, moves: [first, ...later], cv, nextStep, notes }) => {
      const happened = ({ status, daysAgo }: typeof first) => ({
        ...{ id: ids.new(), status, on: addDays(today, -daysAgo) },
      });
      return {
        ...{ id: ids.new(), external: { title, company }, copyId: copies[cv].id },
        moves: [happened(first), ...later.map(happened)],
        nextStep: nextStep
          ? { on: dayFrom(today, nextStep.inDays), label: nextStep.label[lang] }
          : null,
        notes: notes?.[lang] ?? null,
      };
    },
  );
  if (toSend) {
    // Never on a day before we had the job.
    const isNew = romeDay(toSend.firstSeenAt) >= today;
    sent.unshift({
      ...{ id: ids.new(), jobId: toSend.id, copyId: copies.en.id, nextStep: null, notes: null },
      moves: [{ id: ids.new(), status: "applied", on: isNew ? today : addDays(today, -1) }],
    });
  }
  const [insertCv, insertSkills] = insertWholeCv(
    db,
    cvRows.en,
    skills,
    sql`${guest} and ${isEmptyAccount(deps, userId)}`,
  );
  const rest: BatchItem<"sqlite">[] = [
    insertSkills,
    // A finished translation, so it brings no notice.
    ...insertWholeCv(db, { ...cvRows.it, clonedFromCvId: cvIds.en }, skills, condition),
    startPreferences(db, { userId, cvId: cvIds[lang], condition, now }),
    ...insertSavedJobs(db, { userId, jobs: savedJobs, condition, now }),
    ...[copies.en.insert, copies.it.insert],
    ...insertSeededApplications(db, {
      ...{ userId, applications: sent, firstPlace: SAVED_JOBS + 1, condition, now },
    }),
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
