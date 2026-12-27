import type { posting } from "@jobdash/db/schema/jobs";

/** A posting that its source hasn't shown for this long has closed, whatever else we know. */
export const STALE_AFTER_MS = 60 * 24 * 60 * 60 * 1000;

export type CloseReason = NonNullable<(typeof posting.$inferSelect)["closeReason"]>;

/** What a run learned about one posting, and what was known before it. */
export type Observed = {
  /** The feed had it, or the source said that it is still open. */
  isSeen: boolean;
  /** The source said that it has closed. */
  saidClosed: CloseReason | null;
  expiresAt: Date | null;
  /** Before this run. */
  lastSeenAt: Date;
  missedOkRuns: number;
  /** Null while it is open. */
  closeReason: CloseReason | null;
};
export type RunRules = {
  now: number;
  /** Only an `ok` run shows that a posting is gone: an outage must not close anything. */
  isOk: boolean;
  /** How many `ok` runs in a row it may be missing from. Null when leaving the feed says nothing. */
  closeAfterMissedRuns: number | null;
};
export type State = Pick<Observed, "closeReason" | "missedOkRuns">;

/** Whether a posting is open after a run, and if not, why (ADR 0016). */
export function nextState(posting: Observed, { now, isOk, closeAfterMissedRuns }: RunRules): State {
  const { isSeen, saidClosed, expiresAt, lastSeenAt, closeReason } = posting;
  if (closeReason && !isSeen) return { closeReason, missedOkRuns: posting.missedOkRuns };
  const missedOkRuns = isSeen ? 0 : posting.missedOkRuns + (isOk ? 1 : 0);
  const close = (reason: CloseReason) => ({ closeReason: closeReason ?? reason, missedOkRuns });
  if (saidClosed) return close(saidClosed);
  if (expiresAt && expiresAt.getTime() <= now) return close("expired");
  if (isSeen) return { closeReason: null, missedOkRuns };
  if (isOk && closeAfterMissedRuns !== null && missedOkRuns >= closeAfterMissedRuns)
    return close("absent");
  if (now - lastSeenAt.getTime() >= STALE_AFTER_MS) return close("stale");
  return { closeReason: null, missedOkRuns };
}
