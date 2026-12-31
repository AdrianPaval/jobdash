import type { Db } from "@jobdash/db/client";
import { job, jobSkill } from "@jobdash/db/schema/jobs";
import { eq, inArray, sql, type SQLWrapper } from "drizzle-orm";
import type { CvProfile } from "../cv/profile";
import { inList } from "../in-list";
import { MIN_SKILLS } from "./config";

export type Match = {
  /** The share of the job's skill weight that is on the CV. Null when too little is known of the job. */
  percent: number | null;
  /** How many of its skills are on the CV, and how many it has. */
  have: number;
  of: number;
};

type Totals = Pick<typeof job.$inferSelect, "skillsStatus" | "skillCount" | "skillWeightTotal">;

/** The match of a CV with a job whose skills are at hand. */
export function matchOf(
  { skillsStatus, skillCount, skillWeightTotal }: Totals,
  skills: { weight: number; isOnCv: boolean }[],
): Match {
  const held = skills.filter(({ isOnCv }) => isOnCv);
  const covered = held.reduce((sum, { weight }) => sum + weight, 0);
  const isKnown = skillsStatus !== "pending" && skillCount >= MIN_SKILLS;
  return {
    percent: isKnown && skillWeightTotal ? Math.round((100 * covered) / skillWeightTotal) : null,
    have: held.length,
    of: skills.length,
  };
}

/**
 * The same share for every job, to sort by. Left join `covered` on its `jobId`. The index on
 * `(skill_id, job_id, weight)` holds all it reads.
 */
export function matchShare(db: Db, { skills }: { skills: { skillId: number }[] }) {
  const covered = db
    .select({
      jobId: jobSkill.jobId,
      coveredWeight: sql<number>`sum(${jobSkill.weight})`.as("covered_weight"),
    })
    .from(jobSkill)
    .where(inArray(jobSkill.skillId, inList(skills.map(({ skillId }) => skillId))))
    .groupBy(jobSkill.jobId)
    .as("covered_jobs");
  const share = sql<number | null>`case
    when ${job.skillsStatus} <> 'pending' and ${job.skillCount} >= ${MIN_SKILLS}
    then coalesce(${covered.coveredWeight}, 0) / ${job.skillWeightTotal} end`;
  return { covered, share };
}

/** The same share again, of some jobs only and not rounded. `jobIds` is a subquery. */
export function sharesOf(db: Db, profile: CvProfile, jobIds: SQLWrapper) {
  const { covered, share } = matchShare(db, profile);
  return db
    .select({ jobId: job.id, share })
    .from(job)
    .leftJoin(covered, eq(covered.jobId, job.id))
    .where(inArray(job.id, jobIds));
}
