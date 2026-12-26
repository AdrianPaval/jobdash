import type { Clock } from "../clock";
import type { Ids } from "../ids";

/** A clock that stands still until the test moves it. */
export function steppingClock(start: Date | number) {
  let now = Number(start);
  return {
    now: () => now,
    advance: (ms: number) => {
      now += ms;
    },
  } satisfies Clock & { advance: (ms: number) => void };
}

let sequences = 0;

/** Readable IDs in order. Each sequence has its own prefix, so tests sharing a database don't clash. */
export function sequentialIds(prefix = `t${++sequences}`): Ids {
  let last = 0;
  return { new: () => `${prefix}-${++last}` };
}
