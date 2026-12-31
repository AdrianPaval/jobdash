import { ingestRun } from "@jobdash/db/schema/ingest";
import { job, posting, postingDescription } from "@jobdash/db/schema/jobs";
import { and, eq, inArray, isNotNull, lt, lte } from "drizzle-orm";
import type { Deps } from "../create-core";
import { CLOSED_RETENTION_DAYS } from "../sources/rules";
import { deletePostings, deleteUnusedCompanies } from "./delete-postings";

const DAY = 24 * 60 * 60 * 1000;
const TEXTS_KEPT_FOR = 90 * DAY;
const RUNS_KEPT_FOR = 365 * DAY;

/** One step deletes this many of each at most. */
const DESCRIPTIONS_PER_STEP = 500;
const POSTINGS_PER_STEP = 100;

/**
 * Deletes the next part of what we no longer keep (ADR 0016): the texts of jobs that closed 90 days
 * ago, the records of runs after a year, and the closed postings of a source that limits how long we may
 * have them. An open job is never touched, not even a posting of it that has closed. Call it during a
 * run, when no other run or purge can be at work, and again until it `isDone`.
 */
export async function prune({ db, clock }: Deps) {
  const now = clock.now();
  const closedBefore = new Date(now - TEXTS_KEPT_FOR);
  const [texts, runs] = await db.batch([
    db.delete(postingDescription).where(
      inArray(
        postingDescription.postingId,
        db
          .select({ id: postingDescription.postingId })
          .from(posting)
          .innerJoin(job, eq(job.id, posting.jobId))
          .innerJoin(postingDescription, eq(postingDescription.postingId, posting.id))
          // A job closes with the last of its postings. The posting's own date is there for its index.
          .where(and(lte(posting.closedAt, closedBefore), lte(job.closedAt, closedBefore)))
          .limit(DESCRIPTIONS_PER_STEP),
      ),
    ),
    // Each source's part of a run goes with it.
    db.delete(ingestRun).where(lt(ingestRun.startedAt, new Date(now - RUNS_KEPT_FOR))),
  ]);

  let postings = 0;
  let isDone = texts.meta.changes < DESCRIPTIONS_PER_STEP;
  for (const [sourceKey, days] of Object.entries(CLOSED_RETENTION_DAYS)) {
    const due = await db
      .select({ id: posting.id, jobId: posting.jobId })
      .from(posting)
      .innerJoin(job, eq(job.id, posting.jobId))
      .where(
        and(
          eq(posting.sourceKey, sourceKey),
          isNotNull(job.closedAt),
          lt(posting.firstSeenAt, new Date(now - days * DAY)),
        ),
      )
      .limit(POSTINGS_PER_STEP);
    if (due.length === 0) continue;
    await deletePostings(db, due, new Date(now));
    postings += due.length;
    if (due.length === POSTINGS_PER_STEP) isDone = false;
  }
  if (postings > 0) await deleteUnusedCompanies(db);
  return { descriptions: texts.meta.changes, postings, runs: runs.meta.changes, isDone };
}
