import type { TestCore } from "./test-core";

/**
 * Proves that one facade method keeps users apart: it creates data as one user, calls the method
 * as another, and expects "not found" or nothing.
 */
export type IsolationCase = (world: TestCore) => Promise<void>;

/**
 * One case per method of every facade, however deep, such as `admin.invites.create`. A missing one
 * is a type error (ADR 0024).
 */
export type IsolationMap<Facades> = {
  [Key in keyof Facades]: Facades[Key] extends (...args: never[]) => unknown
    ? IsolationCase
    : IsolationMap<Facades[Key]>;
};
