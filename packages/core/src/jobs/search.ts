import { source } from "@jobdash/db/schema/ingest";
import { company, job, posting } from "@jobdash/db/schema/jobs";
import { and, asc, count, desc, eq, isNull, lt, sql } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import { fail, ok, type Result } from "../result";
import { sourceName } from "./attribution";
import { JOB_ROW, toJobRow, type JobRow } from "./job-row";
import { matchesQuery } from "./search-index";

export type JobSearch = {
  /** Words to find in the title, the company, the role or the skills. Each may be only the start of one. */
  query: string;
  /** The two scopes. Both on: remote jobs open to Italy. Both off: Global, every job. */
  remote: boolean;
  italy: boolean;
  sort: "posted" | "title" | "company";
  direction: "asc" | "desc";
  page: number;
};
export type JobList = {
  /** Jobs found in all, and the pages they fill: at least one. */
  total: number;
  pages: number;
  /** The places of this page's first and last job, counted from 1. */
  from: number;
  to: number;
  jobs: JobRow[];
  /** Open jobs in all, whatever the search. */
  openJobs: number;
  /** The names of the sources whose jobs may be out of date. */
  staleSources: string[];
};

const JOBS_PER_PAGE = 25;

const HOUR = 60 * 60 * 1000;
/** ADR 0016. A source that never had a good run has nothing that could be out of date. */
const STALE_AFTER_MS = 48 * HOUR;

const SORT_BY = {
  posted: job.postedAt,
  title: sql`${job.title} collate nocase`,
  company: company.nameKey,
};

export async function searchJobs(
  { db, clock }: Deps,
  actor: Actor,
  { query, remote, italy, sort, direction, page }: JobSearch,
): Promise<Result<JobList, "not_found">> {
  if (!can(actor.role, "job:read")) return fail("not_found");
  const offset = (page - 1) * JOBS_PER_PAGE;
  const isOpen = isNull(job.closedAt);
  const isFound = and(
    isOpen,
    remote ? eq(job.isRemote, true) : undefined,
    italy ? eq(job.italyEligible, true) : undefined,
    matchesQuery(db, query),
  );
  const [rows, [found], [open], stale] = await db.batch([
    db
      .select(JOB_ROW)
      .from(job)
      .innerJoin(company, eq(company.id, job.companyId))
      .innerJoin(posting, eq(posting.id, job.representativePostingId))
      .where(isFound)
      // The id last, so that every order is total and pages neither repeat nor skip a job.
      .orderBy((direction === "asc" ? asc : desc)(SORT_BY[sort]), desc(job.postedAt), desc(job.id))
      .limit(JOBS_PER_PAGE)
      .offset(offset),
    db.select({ jobs: count() }).from(job).where(isFound),
    db.select({ jobs: count() }).from(job).where(isOpen),
    db
      .select({ key: source.key, company: source.name })
      .from(source)
      .where(
        and(
          eq(source.enabled, true),
          isNull(source.removedAt),
          lt(source.lastOkRunAt, new Date(clock.now() - STALE_AFTER_MS)),
        ),
      )
      .orderBy(source.key),
  ]);
  const total = found?.jobs ?? 0;
  return ok({
    total,
    pages: Math.max(1, Math.ceil(total / JOBS_PER_PAGE)),
    from: offset + 1,
    to: offset + rows.length,
    jobs: rows.map((row) => toJobRow(row, clock.now())),
    openJobs: open?.jobs ?? 0,
    staleSources: stale.map(sourceName),
  });
}
