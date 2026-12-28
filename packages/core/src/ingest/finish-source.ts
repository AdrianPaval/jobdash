import { ingestRun, source, sourceRun } from "@jobdash/db/schema/ingest";
import { posting } from "@jobdash/db/schema/jobs";
import { and, desc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import type { Deps } from "../create-core";
import { isBoard } from "./board-key";
import { closePostings, LIFECYCLE } from "./close-postings";
import { inList } from "../in-list";
import type { CloseReason } from "./lifecycle";

/** Above this share of invalid items, the source has probably changed (ADR 0016). */
export const MAX_INVALID_SHARE = 0.2;
/** With fewer open postings than this, an empty feed can be true (ADR 0016). */
const MIN_OPEN_TO_DOUBT_EMPTY = 3;
/** A renamed board is empty too, and one with a single job is as real as any (ADR 0019). */
const MIN_OPEN_TO_DOUBT_EMPTY_BOARD = 1;
/** From this size on, a feed that loses more than half was probably cut off. */
const MIN_FEED_TO_DOUBT_SHRINKING = 20;
/** The runs a feed is compared with. One that stays small for this long has really shrunk. */
const RUNS_TO_COMPARE = 7;
/** From this many on, closing more than half of what was checked is probably a mistake of the source. */
const MIN_CLOSED_TO_DOUBT = 10;

type Counts = { fetched: number; new: number; updated: number; invalid: number };
type FinishSource = {
  runId: number;
  sourceKey: string;
  counts: Counts;
  /** Why the source stopped early, as a short code. */
  problem: string | null;
  /** How many `ok` runs a posting may be missing from. Null when leaving the feed says nothing. */
  closeAfterMissedRuns: number | null;
  /** What the source answered about postings we have open, by its own ids. Null if it can't be asked. */
  checked: Checked | null;
};
type Checked = { closed: string[]; open: string[]; closeReason: CloseReason };

/** The open postings that this run's feed left out, by the source's own ids. The longest unseen come first. */
export async function unseenPostings(
  { db }: Deps,
  { sourceKey, runId }: { sourceKey: string; runId: number },
) {
  const rows = await db
    .select({ sourceId: posting.sourceId })
    .from(posting)
    .where(
      and(
        eq(posting.sourceKey, sourceKey),
        isNull(posting.closedAt),
        ne(posting.lastSeenRunId, runId),
      ),
    )
    .orderBy(posting.lastSeenAt, posting.id);
  return rows.map(({ sourceId }) => sourceId);
}

/** What makes an answer doubtful, though it arrived. Doubtful runs never count as absence. */
function doubtAbout(
  { sourceKey, counts, checked }: FinishSource,
  { open, usualSize, wasDoubted }: { open: number; usualSize: number; wasDoubted: boolean },
) {
  const { fetched, invalid } = counts;
  if (invalid > fetched * MAX_INVALID_SHARE) return "too_many_invalid";
  const minOpen = isBoard(sourceKey) ? MIN_OPEN_TO_DOUBT_EMPTY_BOARD : MIN_OPEN_TO_DOUBT_EMPTY;
  if (fetched === 0 && open >= minOpen) return "empty_feed";
  if (usualSize >= MIN_FEED_TO_DOUBT_SHRINKING && fetched < usualSize / 2) return "feed_shrunk";
  return checked && isTooManyClosed(checked) && !wasDoubted ? "too_many_closed" : null;
}
const isTooManyClosed = ({ closed, open }: Pick<Checked, "closed" | "open">) =>
  closed.length >= MIN_CLOSED_TO_DOUBT && closed.length > open.length;

/** Records how one source did, closes and reopens its postings, and gives its status. */
export async function finishSource({ db, clock }: Deps, input: FinishSource) {
  const { runId, sourceKey, counts, problem, closeAfterMissedRuns, checked } = input;
  const ofSource = eq(posting.sourceKey, sourceKey);
  const [[run], [done], lastRuns, rows] = await db.batch([
    db.select({ startedAt: ingestRun.startedAt }).from(ingestRun).where(eq(ingestRun.id, runId)),
    db
      .select({ status: sourceRun.status })
      .from(sourceRun)
      .where(and(eq(sourceRun.ingestRunId, runId), eq(sourceRun.sourceKey, sourceKey))),
    db
      .select({ fetched: sourceRun.fetched, problem: sourceRun.problem })
      .from(sourceRun)
      .where(and(eq(sourceRun.sourceKey, sourceKey), ne(sourceRun.status, "failed")))
      .orderBy(desc(sourceRun.id))
      .limit(RUNS_TO_COMPARE),
    db
      .select(LIFECYCLE)
      .from(posting)
      .where(and(ofSource, or(isNull(posting.closedAt), eq(posting.lastSeenRunId, runId)))),
  ]);
  if (!run) throw new Error("There is no such run");
  if (done) return done.status; // a repeated step: everything below is one batch

  const wasDoubted = lastRuns[0]?.problem === "too_many_closed";
  const doubt = doubtAbout(input, {
    open: rows.filter((row) => row.closeReason === null).length,
    usualSize: Math.max(0, ...lastRuns.map(({ fetched }) => fetched)),
    // Asked again, the source says the same: then it is so.
    wasDoubted,
  });
  const status = problem ? "failed" : doubt ? "degraded" : "ok";
  // A job we couldn't read is still on the board, and we don't know which one it was (ADR 0019).
  const isUnsure = isBoard(sourceKey) && counts.invalid > 0;
  const saidClosed = new Set(
    checked && (wasDoubted || !isTooManyClosed(checked)) ? checked.closed : [],
  );
  const saidOpen = new Set(checked?.open);
  const now = clock.now();
  const { closed, reopened, statements } = closePostings(
    db,
    rows,
    (row) => ({
      isSeen: row.lastSeenRunId === runId || saidOpen.has(row.sourceId),
      saidClosed: checked && saidClosed.has(row.sourceId) ? checked.closeReason : null,
    }),
    { now, isOk: status === "ok" && !isUnsure, closeAfterMissedRuns },
  );
  await db.batch([
    db.insert(sourceRun).values({
      ingestRunId: runId,
      sourceKey,
      status,
      ...counts,
      closed,
      reopened,
      problem: problem ?? doubt,
      durationMs: now - run.startedAt.getTime(),
    }),
    db
      .update(posting)
      .set({ lastSeenAt: run.startedAt, lastSeenRunId: runId, missedOkRuns: 0 })
      .where(and(ofSource, inArray(posting.sourceId, inList([...saidOpen])))),
    ...statements,
    ...(status === "ok"
      ? [
          db
            .update(source)
            .set({ lastOkRunAt: new Date(now) })
            .where(eq(source.key, sourceKey)),
        ]
      : []),
  ]);
  return status;
}
