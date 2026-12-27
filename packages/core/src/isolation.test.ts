import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import type { UserFacades } from "./facades";
import { makeActor, testCore, type IsolationCase, type IsolationMap } from "./testing/index";

/** Every method of every facade, called by a user who must not see the data. */
const CASES: IsolationMap<UserFacades> = {
  jobs: {
    // Jobs belong to nobody: everyone sees the same ones, and nothing about who else looked.
    list: async (world) => {
      const [guest, member] = [await makeActor(world), await makeActor(world, "member")];
      const [forGuest, forMember] = await Promise.all(
        [guest, member].map((actor) => world.core.as(actor).jobs.list({ page: 1 })),
      );
      expect(forGuest).toEqual(forMember);
      expect(JSON.stringify(forGuest)).not.toContain(member.userId);
    },
  },
};

type Cases = { [name: string]: IsolationCase | Cases };
function runAll(cases: Cases, path: string[] = []) {
  for (const [name, entry] of Object.entries(cases)) {
    const here = [...path, name];
    if (typeof entry === "function")
      test(`${here.join(".")} keeps users apart`, () => entry(testCore(env)));
    else runAll(entry, here);
  }
}
runAll(CASES);

// `pnpm typecheck` runs this one: an unused `@ts-expect-error` fails it.
test("a facade method without an isolation case doesn't compile", () => {
  type Cv = { list: () => void; get: (id: string) => string };
  type Sample = { cv: Cv };
  type Nested = { admin: { invites: { create: () => void; revoke: () => void } } };
  const run: IsolationCase = () => Promise.resolve();
  const complete: IsolationMap<Sample> = { cv: { list: run, get: run } };
  // @ts-expect-error -- `get` has no case
  const missingMethod: IsolationMap<Sample> = { cv: { list: run } };
  // @ts-expect-error -- `cv` has no cases at all
  const missingFacade: IsolationMap<Sample> = {};
  // @ts-expect-error -- `admin.invites.revoke` has no case
  const missingNested: IsolationMap<Nested> = { admin: { invites: { create: run } } };
  // @ts-expect-error -- one case doesn't stand for all of `invites`
  const oneForAll: IsolationMap<Nested> = { admin: { invites: run } };
  expect([complete, missingMethod, missingFacade, missingNested, oneForAll]).toHaveLength(5);
});
