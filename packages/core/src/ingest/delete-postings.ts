import type { Db } from "@jobdash/db/client";
import { company, job, posting } from "@jobdash/db/schema/jobs";
import { and, eq, inArray, notExists, notInArray, sql } from "drizzle-orm";
import { keepAsExternal } from "../applications/purged-jobs";
import { inList } from "../in-list";
import { refreshJobs } from "./refresh-jobs";

/**
 * Deletes postings for good, with their descriptions. A job with others goes on without them. One left
 * with none is deleted, and whoever saved it keeps a copy of what it was.
 */
export function deletePostings(db: Db, postings: { id: number; jobId: number }[], now: Date) {
  const ids = inList(postings.map(({ id }) => id));
  const jobIds = inList([...new Set(postings.map(({ jobId }) => jobId))]);
  const hasNoOther = notExists(
    db
      .select({ id: posting.id })
      .from(posting)
      .where(and(eq(posting.jobId, job.id), notInArray(posting.id, ids))),
  );
  const ofJob = (jobId: unknown) => sql`from ${job}
    inner join ${company} on ${company.id} = ${job.companyId}
    inner join ${posting} on ${posting.id} = ${job.representativePostingId}
    where ${job.id} = ${jobId}`;
  return db.batch([
    keepAsExternal(
      db,
      db
        .select({ id: job.id })
        .from(job)
        .where(and(inArray(job.id, jobIds), hasNoOther)),
      (jobId) => ({
        title: sql`(select ${job.title} ${ofJob(jobId)})`,
        company: sql`(select ${company.name} ${ofJob(jobId)})`,
        url: sql`(select ${posting.applyUrl} ${ofJob(jobId)})`,
        closedOn: sql`(select date(${job.closedAt} / 1000, 'unixepoch') ${ofJob(jobId)})`,
      }),
      now,
    ),
    // A job and its posting point at each other, so the job lets go first.
    db
      .update(job)
      .set({ representativePostingId: null })
      .where(inArray(job.representativePostingId, ids)),
    db.delete(posting).where(inArray(posting.id, ids)),
    db
      .delete(job)
      .where(
        and(
          inArray(job.id, jobIds),
          notExists(db.select({ id: posting.id }).from(posting).where(eq(posting.jobId, job.id))),
        ),
      ),
    ...refreshJobs(db, jobIds, now),
  ]);
}

/** Names that came with jobs, and that nothing uses any more. */
export const deleteUnusedCompanies = (db: Db) =>
  db
    .delete(company)
    .where(
      and(
        notInArray(company.id, db.select({ id: job.companyId }).from(job)),
        notInArray(company.id, db.select({ id: posting.companyId }).from(posting)),
      ),
    );
