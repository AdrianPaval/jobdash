import type { TestCore } from "./test-core";

/**
 * Proves that one facade method keeps users apart: it creates data as one user, calls the method
 * as another, and expects "not found" or nothing.
 */
export type IsolationCase = (world: TestCore) => Promise<void>;

/** One case per method of every facade. A missing one is a type error (ADR 0024). */
export type IsolationMap<Facades> = {
  [Facade in keyof Facades]: { [Method in keyof Facades[Facade]]: IsolationCase };
};
