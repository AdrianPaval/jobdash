/** The time in epoch milliseconds. Injected, and always bound into SQL as a parameter. */
export type Clock = { now(): number };

export const systemClock: Clock = { now: () => Date.now() };
