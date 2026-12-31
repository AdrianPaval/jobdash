import { company, job, posting, postingDescription } from "@jobdash/db/schema/jobs";
import { and, eq, isNull, or } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import { isTrackedBy } from "../applications/tracked";
import type { Deps } from "../create-core";
import type { CvProfile } from "../cv/profile";
import { fail, ok, type Result } from "../result";
import { JOB_ROW, toJobRow, type JobRow } from "./job-row";

export type JobDetail = JobRow & {
  /** Sanitised when it was stored (ADR 0016), so it is safe to put on a page as it is. */
  descriptionHtml: string | null;
  /** Set only on a job that this user saved, for nobody else sees a closed one. */
  closedAt: Date | null;
};

/** Not found once it closes, except by a user who saved it. */
export async function jobDetail(
  { db, clock }: Deps,
  actor: Actor,
  activeProfile: () => Promise<CvProfile | null>,
  { id }: { id: number },
): Promise<Result<JobDetail, "not_found">> {
  if (!can(actor.role, "job:read")) return fail("not_found");
  const query = db
    .select({
      row: JOB_ROW,
      descriptionHtml: postingDescription.htmlSanitized,
      closedAt: job.closedAt,
    })
    .from(job)
    .innerJoin(company, eq(company.id, job.companyId))
    .innerJoin(posting, eq(posting.id, job.representativePostingId))
    .leftJoin(postingDescription, eq(postingDescription.postingId, posting.id))
    .where(and(eq(job.id, id), or(isNull(job.closedAt), isTrackedBy(db, actor.userId, job.id))));
  const [[found], profile] = await Promise.all([query, activeProfile()]);
  if (!found) return fail("not_found");
  const { row, descriptionHtml, closedAt } = found;
  return ok({ ...toJobRow(row, clock.now(), profile), descriptionHtml, closedAt });
}
