import { company, job, posting } from "@jobdash/db/schema/jobs";
import { count, desc, eq, isNull } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import { fail, ok, type Result } from "../result";
import { attributionFor, type Attribution } from "./attribution";

export type JobRow = {
  id: number;
  title: string;
  company: string;
  workMode: "remote" | "hybrid" | "onsite" | "unknown";
  /** Where, in the source's own words. */
  location: string | null;
  postedAt: Date;
  applyUrl: string;
  /** Which source to name, and its page about this job (ADR 0016). */
  attribution: Attribution;
};
export type JobList = {
  /** Open jobs in all, and the pages they fill: at least one. */
  total: number;
  pages: number;
  /** The places of this page's first and last job, counted from 1. */
  from: number;
  to: number;
  jobs: JobRow[];
};

const JOBS_PER_PAGE = 25;

export const createJobs = ({ db }: Deps, actor: Actor) => ({
  /** One page of the open jobs, newest first. Empty after the last page. */
  list: async ({ page }: { page: number }): Promise<Result<JobList, "not_found">> => {
    if (!can(actor.role, "job:read")) return fail("not_found");
    const offset = (page - 1) * JOBS_PER_PAGE;
    const isOpen = isNull(job.closedAt);
    const [rows, totals] = await db.batch([
      db
        .select({
          id: job.id,
          title: job.title,
          company: company.name,
          workMode: job.workMode,
          location: posting.locationText,
          postedAt: job.postedAt,
          applyUrl: posting.applyUrl,
          url: posting.url,
          sourceKey: posting.sourceKey,
        })
        .from(job)
        .innerJoin(company, eq(company.id, job.companyId))
        .innerJoin(posting, eq(posting.id, job.representativePostingId))
        .where(isOpen)
        .orderBy(desc(job.postedAt), desc(job.id))
        .limit(JOBS_PER_PAGE)
        .offset(offset),
      db.select({ total: count() }).from(job).where(isOpen),
    ]);
    const total = totals[0]?.total ?? 0;
    return ok({
      total,
      pages: Math.max(1, Math.ceil(total / JOBS_PER_PAGE)),
      from: offset + 1,
      to: offset + rows.length,
      jobs: rows.map(({ url, sourceKey, ...row }) => ({
        ...row,
        attribution: attributionFor(sourceKey, url),
      })),
    });
  },
});
