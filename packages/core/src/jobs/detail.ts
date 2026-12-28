import { company, job, posting, postingDescription } from "@jobdash/db/schema/jobs";
import { and, eq, isNull } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import type { CvProfile } from "../cv/profile";
import { fail, ok, type Result } from "../result";
import { JOB_ROW, toJobRow, type JobRow } from "./job-row";

export type JobDetail = JobRow & {
  /** Sanitised when it was stored (ADR 0016), so it is safe to put on a page as it is. */
  descriptionHtml: string | null;
};

/** Not found once it closes. A user who saved it will still see it, from issue #12 on. */
export async function jobDetail(
  { db, clock }: Deps,
  actor: Actor,
  activeProfile: () => Promise<CvProfile | null>,
  { id }: { id: number },
): Promise<Result<JobDetail, "not_found">> {
  if (!can(actor.role, "job:read")) return fail("not_found");
  const query = db
    .select({ row: JOB_ROW, descriptionHtml: postingDescription.htmlSanitized })
    .from(job)
    .innerJoin(company, eq(company.id, job.companyId))
    .innerJoin(posting, eq(posting.id, job.representativePostingId))
    .leftJoin(postingDescription, eq(postingDescription.postingId, posting.id))
    .where(and(eq(job.id, id), isNull(job.closedAt)));
  const [[found], profile] = await Promise.all([query, activeProfile()]);
  if (!found) return fail("not_found");
  const { row, descriptionHtml } = found;
  return ok({ ...toJobRow(row, clock.now(), profile), descriptionHtml });
}
