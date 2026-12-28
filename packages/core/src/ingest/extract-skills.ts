import { company, job, jobSkill, posting, postingDescription } from "@jobdash/db/schema/jobs";
import { and, asc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import type { Deps } from "../create-core";
import { indexJobs } from "../jobs/search-index";
import { SCORING_VERSION, skillTotals, weightOf } from "../scoring/config";
import { readDictionaries, taxonomyVersion } from "../skills/dictionary";
import { findMentions, matchKey } from "../skills/match";
import { roleIn, seniorityIn } from "../skills/title";
import { inList } from "../in-list";

/** A step reads this many texts at most, a few hundred kilobytes. */
const JOBS_PER_STEP = 50;

/**
 * The dictionary step (ADR 0017): reads the skills, the role and the level of the next jobs that need
 * it. Those are the new and changed ones, and the open ones that an older taxonomy or scoring config was
 * used for. Call it again with `next` until that is null. A job that has been read isn't found again, so
 * a repeated step is safe.
 */
export async function extractSkills({ db }: Deps, { after }: { after: number | null }) {
  const taxonomy = await taxonomyVersion(db);
  const jobs = await db
    .select({
      id: job.id,
      companyKey: company.nameKey,
      title: posting.title,
      text: postingDescription.textPlain,
      contentHash: posting.contentHash,
    })
    .from(job)
    .innerJoin(company, eq(company.id, job.companyId))
    .innerJoin(posting, eq(posting.id, job.representativePostingId))
    .leftJoin(postingDescription, eq(postingDescription.postingId, posting.id))
    .where(
      and(
        gt(job.id, after ?? 0),
        or(
          eq(job.skillsStatus, "pending"),
          and(
            isNull(job.closedAt),
            or(
              sql`${job.taxonomyVersion} is not ${taxonomy}`,
              sql`${job.scoringVersion} is not ${SCORING_VERSION}`,
            ),
          ),
        ),
      ),
    )
    .orderBy(asc(job.id))
    .limit(JOBS_PER_STEP);
  if (jobs.length === 0) return { read: 0, next: null };

  const { skills, roles, categories } = await readDictionaries(db);
  const found = jobs.map(({ id, companyKey, title, text, contentHash }) => {
    const ownName = matchKey(companyKey);
    const jobSkills = findMentions(skills, `${title}\n${text ?? ""}`).flatMap((mention) => {
      const category = categories.get(mention.id);
      // A company that makes a tool names it in every job.
      if (!category || matchKey(mention.mention) === ownName) return [];
      const weight = weightOf("unspecified", category);
      return [{ jobId: id, skillId: mention.id, mention: mention.mention, weight }];
    });
    return {
      id,
      jobSkills,
      values: {
        ...skillTotals(jobSkills.map(({ weight }) => weight)),
        roleId: roleIn(roles, title),
        seniority: seniorityIn(title),
        skillsStatus: "dictionary" as const,
        skillsContentHash: contentHash,
        taxonomyVersion: taxonomy,
        scoringVersion: SCORING_VERSION,
      },
    };
  });
  const ids = inList(jobs.map(({ id }) => id));
  const rows = JSON.stringify(found.flatMap(({ jobSkills }) => jobSkills));
  await db.batch([
    db.delete(jobSkill).where(inArray(jobSkill.jobId, ids)),
    // One parameter for all the rows, because a statement takes at most 100.
    db
      .insert(jobSkill)
      .select(
        sql`select value ->> 'jobId', value ->> 'skillId', 'unspecified', 'dict', value ->> 'mention', value ->> 'weight' from json_each(${rows})`,
      ),
    ...found.map(({ id, values }) => db.update(job).set(values).where(eq(job.id, id))),
    ...indexJobs(db, ids),
  ]);
  return { read: jobs.length, next: jobs.at(-1)?.id ?? null };
}
