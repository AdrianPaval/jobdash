import { expect, test } from "vitest";
import { nextState, type Observed, type RunRules } from "./lifecycle";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-06-15T03:17:00Z");
const daysAgo = (days: number) => new Date(NOW - days * DAY);

/** An open posting that this run didn't see. */
const missing: Observed = {
  isSeen: false,
  saidClosed: null,
  expiresAt: null,
  lastSeenAt: daysAgo(1),
  missedOkRuns: 0,
  closeReason: null,
};
const okRun: RunRules = { now: NOW, isOk: true, closeAfterMissedRuns: 2 };

test.each([
  ["the first ok run without it", 0, 2, { closeReason: null, missedOkRuns: 1 }],
  ["the second", 1, 2, { closeReason: "absent", missedOkRuns: 2 }],
  ["the sixth, of a source that needs seven", 5, 7, { closeReason: null, missedOkRuns: 6 }],
  ["the seventh", 6, 7, { closeReason: "absent", missedOkRuns: 7 }],
  [
    "any number, when leaving the feed says nothing",
    40,
    null,
    { closeReason: null, missedOkRuns: 41 },
  ],
])("absence: %s", (_name, missedOkRuns, closeAfterMissedRuns, expected) => {
  expect(nextState({ ...missing, missedOkRuns }, { ...okRun, closeAfterMissedRuns })).toEqual(
    expected,
  );
});

test("a run that wasn't ok never counts as absence", () => {
  const almost = { ...missing, missedOkRuns: 1 };
  expect(nextState(almost, { ...okRun, isOk: false })).toEqual({
    closeReason: null,
    missedOkRuns: 1,
  });
});

test("being seen starts the count again", () => {
  const seen = { ...missing, isSeen: true, missedOkRuns: 1 };
  expect(nextState(seen, okRun)).toEqual({ closeReason: null, missedOkRuns: 0 });
});

test.each([true, false])("an expiry date that has passed closes it, run ok: %s", (isOk) => {
  const rules = { ...okRun, isOk };
  const expiring = (expiresAt: Date) => ({ ...missing, isSeen: true, expiresAt });
  expect(nextState(expiring(new Date(NOW)), rules).closeReason).toBe("expired");
  expect(nextState(expiring(new Date(NOW + 1)), rules).closeReason).toBeNull();
});

test("the source's own word closes it, even if the feed still has it", () => {
  const said = { ...missing, isSeen: true, saidClosed: "status_closed" } as const;
  expect(nextState(said, okRun).closeReason).toBe("status_closed");
});

test("nothing seen for 60 days closes it, whatever the runs were like", () => {
  const rules = { ...okRun, isOk: false, closeAfterMissedRuns: null };
  expect(nextState({ ...missing, lastSeenAt: daysAgo(59) }, rules).closeReason).toBeNull();
  expect(nextState({ ...missing, lastSeenAt: daysAgo(60) }, rules).closeReason).toBe("stale");
});

test("a closed one reopens only when it is seen again and hasn't expired", () => {
  const closed = { ...missing, closeReason: "absent", missedOkRuns: 2 } as const;
  expect(nextState(closed, okRun)).toEqual({ closeReason: "absent", missedOkRuns: 2 });
  const back = { ...closed, isSeen: true };
  expect(nextState(back, okRun)).toEqual({ closeReason: null, missedOkRuns: 0 });
  expect(nextState({ ...back, expiresAt: daysAgo(1) }, okRun).closeReason).toBe("absent");
});
