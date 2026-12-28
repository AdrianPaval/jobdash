import type { Db } from "@jobdash/db/client";
import { job, jobSkill } from "@jobdash/db/schema/jobs";
import { inArray, sql } from "drizzle-orm";
import type { CvProfile } from "../cv/profile";
import { inList } from "../in-list";

/** With fewer, a percentage would say more than we know (ADR 0020). */
const MIN_SKILLS = 3;

export type Match = {
  /** The share of the job's skill weight that is on the CV. Null when too little is known of the job. */
  percent: number | null;
  /** How many of its skills are on the CV, and how many it has. */
  have: number;
  of: number;
};

type Totals = Pick<typeof job.$inferSelect, "skillsStatus" | "skillWeightTotal">;

/** How well a CV fits a job whose skills are at hand. */
export function matchOf(
  { skillsStatus, skillWeightTotal }: Totals,
  skills: { weight: number; isOnCv: boolean }[],
): Match {
  const held = skills.filter(({ isOnCv }) => isOnCv);
  const covered = held.reduce((sum, { weight }) => sum + weight, 0);
  const isKnown = skillsStatus !== "pending" && skills.length >= MIN_SKILLS;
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
export function matchShare(db: Db, { skills }: CvProfile) {
  const covered = db
    .select({ jobId: jobSkill.jobId, weight: sql<number>`sum(${jobSkill.weight})`.as("covered") })
    .from(jobSkill)
    .where(inArray(jobSkill.skillId, inList(skills.map(({ skillId }) => skillId))))
    .groupBy(jobSkill.jobId)
    .as("covered_jobs");
  const share = sql<number | null>`case
    when ${job.skillsStatus} <> 'pending' and ${job.skillCount} >= ${MIN_SKILLS}
    then coalesce(${covered.weight}, 0) / ${job.skillWeightTotal} end`;
  return { covered, share };
}
