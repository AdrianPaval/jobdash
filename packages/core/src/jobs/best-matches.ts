import type { Db } from "@jobdash/db/client";
import { job } from "@jobdash/db/schema/jobs";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { matchShare } from "../scoring/match";

/**
 * The open jobs that match these skills best, in the order and the scope that Search starts with. A job
 * that has nothing in common with them isn't one.
 */
export async function bestMatches(db: Db, skills: { skillId: number }[], limit: number) {
  const { covered, share } = matchShare(db, { skills });
  const rows = await db
    .select({ id: job.id })
    .from(job)
    .leftJoin(covered, eq(covered.jobId, job.id))
    .where(
      and(isNull(job.closedAt), eq(job.isRemote, true), eq(job.italyEligible, true), gt(share, 0)),
    )
    .orderBy(desc(share), desc(job.postedAt), desc(job.id))
    .limit(limit);
  return rows.map(({ id }) => id);
}
