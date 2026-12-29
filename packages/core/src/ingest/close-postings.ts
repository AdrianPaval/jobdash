import type { Db } from "@jobdash/db/client";
import { posting } from "@jobdash/db/schema/jobs";
import { inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { inList } from "../in-list";
import { nextState, type CloseReason, type RunRules } from "./lifecycle";
import { refreshJobs } from "./refresh-jobs";

/** What the lifecycle of a posting depends on. */
export const LIFECYCLE = {
  id: posting.id,
  jobId: posting.jobId,
  sourceId: posting.sourceId,
  expiresAt: posting.expiresAt,
  lastSeenAt: posting.lastSeenAt,
  lastSeenRunId: posting.lastSeenRunId,
  missedOkRuns: posting.missedOkRuns,
  closeReason: posting.closeReason,
};
type Row = {
  [Key in keyof typeof LIFECYCLE]: (typeof posting.$inferSelect)[Key];
};
type Signals = { isSeen: boolean; saidClosed: CloseReason | null };

/** Closes, reopens and counts these postings after a run, and brings their jobs up to date. */
export function closePostings<T extends Row>(
  db: Db,
  rows: T[],
  signalsOf: (row: T) => Signals,
  rules: RunRules,
) {
  const now = new Date(rules.now);
  const closed = new Map<CloseReason, number[]>();
  const reopened: number[] = [];
  const missed: number[] = [];
  const changedJobs = new Set<number>();
  for (const row of rows) {
    const state = nextState({ ...row, ...signalsOf(row) }, rules);
    if (state.missedOkRuns > row.missedOkRuns) missed.push(row.id);
    if (state.closeReason === row.closeReason) continue;
    changedJobs.add(row.jobId);
    if (state.closeReason === null) reopened.push(row.id);
    else closed.set(state.closeReason, [...(closed.get(state.closeReason) ?? []), row.id]);
  }
  const statements: BatchItem<"sqlite">[] = [
    db
      .update(posting)
      .set({ missedOkRuns: sql`${posting.missedOkRuns} + 1` })
      .where(inArray(posting.id, inList(missed))),
    ...[...closed].map(([closeReason, ids]) =>
      db
        .update(posting)
        .set({ closedAt: now, closeReason, updatedAt: now })
        .where(inArray(posting.id, inList(ids))),
    ),
    db
      .update(posting)
      .set({
        closedAt: null,
        closeReason: null,
        reopenedCount: sql`${posting.reopenedCount} + 1`,
        updatedAt: now,
      })
      .where(inArray(posting.id, inList(reopened))),
    ...(changedJobs.size > 0 ? refreshJobs(db, inList([...changedJobs]), now) : []),
  ];
  const closedCount = [...closed.values()].reduce((sum, ids) => sum + ids.length, 0);
  return { closed: closedCount, reopened: reopened.length, statements };
}
