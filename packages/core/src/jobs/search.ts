import { source } from "@jobdash/db/schema/ingest";
import { company, job, posting } from "@jobdash/db/schema/jobs";
import { and, asc, count, desc, eq, isNull, lt, sql } from "drizzle-orm";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import type { CvProfile } from "../cv/profile";
import { fail, ok, type Result } from "../result";
import { matchShare } from "../scoring/match";
import { sourceName } from "./attribution";
import { JOB_ROW, toJobRow, type JobRow } from "./job-row";
import { matchesQuery } from "./search-index";

export type JobSort = "match" | "posted" | "title" | "company";
export type JobSearch = {
  /** Words to find in the title, the company, the role or the skills. Each may be only the start of one. */
  query: string;
  /** The two scopes. Both on: remote jobs open to Italy. Both off: Global, every job. */
  remote: boolean;
  italy: boolean;
  /** Null for the user's own default: the best match first, or without a CV the newest. */
  sort: JobSort | null;
  /** Null for the one that the order starts with. */
  direction: "asc" | "desc" | null;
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
  /** The order they are in. */
  sort: JobSort;
  direction: "asc" | "desc";
  /** The CV they are matched against. Without skills on it, nothing is. */
  cv: { id: string; name: string; skillCount: number } | null;
  /** Open jobs in all, whatever the search. */
  openJobs: number;
  /** The names of the sources whose jobs may be out of date. */
  staleSources: string[];
};

const JOBS_PER_PAGE = 25;

const HOUR = 60 * 60 * 1000;
/** ADR 0016. A source that never had a good run has nothing that could be out of date. */
const STALE_AFTER_MS = 48 * HOUR;

/** The order each sort starts with: the best, the newest, or A to Z. */
const FIRST_DIRECTION = {
  match: "desc",
  posted: "desc",
  title: "asc",
  company: "asc",
} as const;

const SORT_BY = {
  posted: job.postedAt,
  title: sql`${job.title} collate nocase`,
  company: company.nameKey,
};

export async function searchJobs(
  { db, clock }: Deps,
  actor: Actor,
  activeProfile: () => Promise<CvProfile | null>,
  { query, remote, italy, page, ...asked }: JobSearch,
): Promise<Result<JobList, "not_found">> {
  if (!can(actor.role, "job:read")) return fail("not_found");
  const profile = await activeProfile();
  const canMatch = profile !== null && profile.skills.length > 0;
  const wanted = asked.sort ?? "match";
  const sort = wanted === "match" && !canMatch ? "posted" : wanted;
  const direction = (sort === asked.sort ? asked.direction : null) ?? FIRST_DIRECTION[sort];
  const inOrder = direction === "asc" ? asc : desc;
  const offset = (page - 1) * JOBS_PER_PAGE;
  const isOpen = isNull(job.closedAt);
  const isFound = and(
    isOpen,
    remote ? eq(job.isRemote, true) : undefined,
    italy ? eq(job.italyEligible, true) : undefined,
    matchesQuery(db, query),
  );
  // The id last, so that every order is total and pages neither repeat nor skip a job.
  const thenNewest = [desc(job.postedAt), desc(job.id)];
  const jobs = db
    .select(JOB_ROW)
    .from(job)
    .innerJoin(company, eq(company.id, job.companyId))
    .innerJoin(posting, eq(posting.id, job.representativePostingId))
    .$dynamic();
  if (sort === "match" && profile) {
    // No index has this order, so every job found is sorted. Only those of the page are read in full.
    const { covered, share } = matchShare(db, profile);
    const best = db
      .select({ id: job.id, share: share.as("share") })
      .from(job)
      .leftJoin(covered, eq(covered.jobId, job.id))
      .where(isFound)
      .orderBy(asc(isNull(share)), inOrder(share), ...thenNewest)
      .limit(JOBS_PER_PAGE)
      .offset(offset)
      .as("best");
    jobs
      .innerJoin(best, eq(best.id, job.id))
      .orderBy(asc(isNull(best.share)), inOrder(best.share), ...thenNewest);
  } else if (sort !== "match")
    jobs
      .where(isFound)
      .orderBy(inOrder(SORT_BY[sort]), ...thenNewest)
      .limit(JOBS_PER_PAGE)
      .offset(offset);
  const [rows, [found], [open], stale] = await db.batch([
    jobs,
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
    jobs: rows.map((row) => toJobRow(row, clock.now(), profile)),
    sort,
    direction,
    cv: profile && { id: profile.cvId, name: profile.name, skillCount: profile.skills.length },
    openJobs: open?.jobs ?? 0,
    staleSources: stale.map(sourceName),
  });
}
