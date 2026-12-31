import { source } from "@jobdash/db/schema/ingest";
import { posting } from "@jobdash/db/schema/jobs";
import { and, asc, eq, isNotNull, not } from "drizzle-orm";
import type { Deps } from "../create-core";
import { deletePostings, deleteUnusedCompanies } from "./delete-postings";
import { runIsGoing } from "./one-at-a-time";
import { rawFolderOf } from "./raw-files";

/** One step deletes this many postings at most, and this many files. */
const POSTINGS_PER_STEP = 100;
const FILES_PER_STEP = 500;

type Purged = {
  /** `waiting`: a run is going, and nothing was done. `more`: call it again. */
  state: "waiting" | "more" | "done";
  /** How many postings this step deleted. */
  postings: number;
};

/** The sources whose purge was asked for and isn't done yet. */
export async function purgesToDo({ db }: Deps) {
  const rows = await db
    .select({ key: source.key })
    .from(source)
    .where(isNotNull(source.purgeRequestedAt))
    .orderBy(asc(source.purgeRequestedAt), asc(source.key));
  return rows.map(({ key }) => key);
}

/**
 * Deletes the next part of what we have from a source (ADR 0019). Every part leaves jobs, saved jobs and
 * the search index as they should be, so it can stop after any of them. It never works while a run is
 * going, and no run starts right after a part of it.
 */
export async function purgeSource(
  { db, files, clock }: Deps,
  { sourceKey }: { sourceKey: string },
): Promise<Purged> {
  const now = new Date(clock.now());
  const isAskedFor = and(eq(source.key, sourceKey), isNotNull(source.purgeRequestedAt));
  const { meta } = await db
    .update(source)
    .set({ purgeWorkedAt: now })
    .where(and(isAskedFor, not(runIsGoing(db, clock.now()))));
  if (meta.changes === 0) {
    const [asked] = await db.select({ key: source.key }).from(source).where(isAskedFor);
    return { state: asked ? "waiting" : "done", postings: 0 };
  }

  const next = await db
    .select({ id: posting.id, jobId: posting.jobId })
    .from(posting)
    .where(eq(posting.sourceKey, sourceKey))
    .limit(POSTINGS_PER_STEP);
  if (next.length > 0) {
    await deletePostings(db, next, now);
    return { state: "more", postings: next.length };
  }

  const { objects, truncated } = await files.list({
    prefix: rawFolderOf(sourceKey),
    limit: FILES_PER_STEP,
  });
  if (objects.length > 0) await files.delete(objects.map(({ key }) => key));
  if (truncated) return { state: "more", postings: 0 };

  await db.batch([
    deleteUnusedCompanies(db),
    // Switched on again, it starts as a new source does: what it has by then is backlog.
    db
      .update(source)
      .set({
        purgeRequestedAt: null,
        purgeWorkedAt: null,
        lastOkRunAt: null,
        highWaterMark: null,
      })
      .where(isAskedFor),
  ]);
  return { state: "done", postings: 0 };
}
