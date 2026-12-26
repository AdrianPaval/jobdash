import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import type { UserFacades } from "./facades";
import { testCore, type IsolationCase, type IsolationMap } from "./testing/index";

/** Every method of every facade, called by a user who must not see the data. */
const CASES: IsolationMap<UserFacades> = {};

for (const [facade, methods] of Object.entries<Record<string, IsolationCase>>(CASES)) {
  for (const [method, run] of Object.entries(methods))
    test(`${facade}.${method} keeps users apart`, () => run(testCore(env)));
}

// `pnpm typecheck` runs this one: an unused `@ts-expect-error` fails it.
test("a facade method without an isolation case doesn't compile", () => {
  type Sample = { cv: { list: () => void; get: () => void } };
  const run: IsolationCase = () => Promise.resolve();
  const complete: IsolationMap<Sample> = { cv: { list: run, get: run } };
  // @ts-expect-error -- `get` has no case
  const missingMethod: IsolationMap<Sample> = { cv: { list: run } };
  // @ts-expect-error -- `cv` has no cases at all
  const missingFacade: IsolationMap<Sample> = {};
  expect([complete, missingMethod, missingFacade]).toHaveLength(3);
});
