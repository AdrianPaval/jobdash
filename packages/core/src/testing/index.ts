/** For tests only, in every tier. Lint refuses it anywhere else. */
export { makeActor, makeUser } from "./factories";
export { sequentialIds, steppingClock } from "./fakes";
export type { IsolationCase, IsolationMap } from "./isolation";
export { testCore, type TestCore } from "./test-core";
