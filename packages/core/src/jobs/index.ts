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
export type JobList = { total: number; jobs: JobRow[] };

/** Pages come with search (1.3). Until then a longer list would only slow the page down. */
const MOST_ROWS = 300;

export const createJobs = ({ db }: Deps, actor: Actor) => ({
  /** Open jobs, newest first, and how many there are in all. */
  list: async (): Promise<Result<JobList, "not_found">> => {
    if (!can(actor.role, "job:read")) return fail("not_found");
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
        .limit(MOST_ROWS),
      db.select({ total: count() }).from(job).where(isOpen),
    ]);
    return ok({
      total: totals[0]?.total ?? 0,
      jobs: rows.map(({ url, sourceKey, ...row }) => ({
        ...row,
        attribution: attributionFor(sourceKey, url),
      })),
    });
  },
});
