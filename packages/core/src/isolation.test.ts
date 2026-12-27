import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import type { UserFacades } from "./facades";
import {
  EVERY_JOB,
  listAllJobs,
  makeActor,
  makePosting,
  newSource,
  runSource,
  testCore,
  type IsolationCase,
  type IsolationMap,
  type TestCore,
} from "./testing/index";

const twoAccounts = async (world: TestCore) =>
  [
    world.core.as(await makeActor(world)).account,
    world.core.as(await makeActor(world)).account,
  ] as const;

/** Every method of every facade, called by a user who must not see the data. */
const CASES: IsolationMap<UserFacades> = {
  account: {
    scope: async (world) => {
      const [mine, theirs] = await twoAccounts(world);
      await theirs.saveScope({ remote: false, italy: false });
      expect(await mine.scope()).toEqual({ ok: true, value: { remote: true, italy: true } });
    },
    saveScope: async (world) => {
      const [mine, theirs] = await twoAccounts(world);
      await theirs.saveScope({ remote: false, italy: true });
      await mine.saveScope({ remote: true, italy: false });
      expect(await theirs.scope()).toEqual({ ok: true, value: { remote: false, italy: true } });
    },
  },
  jobs: {
    // Jobs belong to nobody: everyone sees the same ones, and nothing about who else looked.
    search: async (world) => {
      const [guest, member] = [await makeActor(world), await makeActor(world, "member")];
      const [forGuest, forMember] = await Promise.all(
        [guest, member].map((actor) => world.core.as(actor).jobs.search(EVERY_JOB)),
      );
      expect(forGuest).toEqual(forMember);
      expect(JSON.stringify(forGuest)).not.toContain(member.userId);
    },
    detail: async (world) => {
      await runSource(world, newSource(), [makePosting()]);
      const [guest, member] = [await makeActor(world), await makeActor(world, "member")];
      const [job] = await listAllJobs(world);
      const id = job?.id ?? 0;
      const [forGuest, forMember] = await Promise.all(
        [guest, member].map((actor) => world.core.as(actor).jobs.detail({ id })),
      );
      expect(forGuest).toMatchObject({ ok: true });
      expect(forGuest).toEqual(forMember);
      expect(JSON.stringify(forGuest)).not.toContain(member.userId);
    },
  },
  sources: {
    // Sources belong to nobody either.
    list: async (world) => {
      const [guest, member] = [await makeActor(world), await makeActor(world, "member")];
      const forGuest = await world.core.as(guest).sources.list();
      expect(forGuest).toMatchObject({ ok: true });
      expect(forGuest).toEqual(await world.core.as(member).sources.list());
    },
    runs: async (world) => {
      await runSource(world, newSource(), [makePosting()]);
      for (const role of ["user", "member"] as const) {
        const answer = await world.core.as(await makeActor(world, role)).sources.runs();
        expect(answer).toEqual({ ok: false, error: { code: "not_found" } });
      }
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
