import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import type { UserFacades } from "./facades";
import {
  EVERY_JOB,
  listAllJobs,
  makeActor,
  makeCv,
  makeExternal,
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

const NOT_FOUND = { ok: false, error: { code: "not_found" } };

const twoOwnersOfCvs = async (world: TestCore) => {
  const withCv = async () => {
    const actor = await makeActor(world);
    return { cv: world.core.as(actor).cv, id: await makeCv(world, actor) };
  };
  return [await withCv(), await withCv()] as const;
};

const idOf = ({ value }: { value: { id: string } }) => value.id;
/** Two users who saved the same two jobs, in the same order. */
const twoQueues = async (world: TestCore) => {
  await runSource(world, newSource(), [makePosting(), makePosting({ title: "Data Analyst" })]);
  const [first, second] = await listAllJobs(world);
  const withQueue = async () => {
    const actor = await makeActor(world);
    const { applications } = world.core.as(actor);
    const saved = [];
    for (const job of [first, second]) {
      const answer = await applications.save({ jobId: job?.id ?? 0 });
      if (!answer.ok) throw new Error(answer.error.code);
      saved.push(idOf(answer));
    }
    const order = async () => {
      const answer = await applications.applyNext();
      return answer.ok ? answer.value.queue.map(({ id }) => id) : [];
    };
    return { actor, applications, saved, order };
  };
  return [await withQueue(), await withQueue()] as const;
};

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
  applications: {
    applyNext: async (world) => {
      const [mine, theirs] = await twoQueues(world);
      await makeExternal(world, theirs.actor, { externalTitle: "Theirs" });
      const answer = await mine.applications.applyNext();
      expect(await mine.order()).toEqual(mine.saved);
      expect(JSON.stringify(answer)).not.toContain("Theirs");
    },
    saved: async (world) => {
      const [mine, theirs] = await twoQueues(world);
      const answer = await mine.applications.saved();
      expect(answer).toMatchObject({ ok: true, value: { count: 2 } });
      for (const id of theirs.saved) expect(JSON.stringify(answer)).not.toContain(id);
    },
    save: async (world) => {
      const [mine, theirs] = await twoQueues(world);
      const [job] = await listAllJobs(world);
      const jobId = job?.id ?? 0;
      const undo = { sortOrder: 1, savedAt: new Date(0) };
      await mine.applications.unsave({ id: mine.saved[0] ?? "" });
      await mine.applications.unsave({ id: mine.saved[1] ?? "" });
      await mine.applications.save({ jobId, undo });
      expect(await mine.order()).toHaveLength(1);
      expect(await theirs.order()).toEqual(theirs.saved);
    },
    unsave: async (world) => {
      const [mine, theirs] = await twoQueues(world);
      for (const id of theirs.saved)
        expect(await mine.applications.unsave({ id })).toEqual(NOT_FOUND);
      expect(await theirs.order()).toEqual(theirs.saved);
    },
    reorder: async (world) => {
      const [mine, theirs] = await twoQueues(world);
      const backwards = [...theirs.saved].reverse();
      expect(await mine.applications.reorder({ ids: backwards })).toEqual(NOT_FOUND);
      await mine.applications.reorder({ ids: [...backwards, ...mine.saved] });
      expect(await theirs.order()).toEqual(theirs.saved);
      expect(await mine.order()).toEqual(mine.saved);
    },
    resortByMatch: async (world) => {
      const [mine, theirs] = await twoQueues(world);
      await makeCv(world, mine.actor, { skills: ["docker"] });
      const answer = await mine.applications.resortByMatch();
      expect(answer).toEqual({ ok: true, value: { previous: mine.saved } });
      expect(await theirs.order()).toEqual(theirs.saved);
    },
  },
  // `cv.test.ts` asks for another user's CV in every role.
  cv: {
    list: async (world) => {
      const [mine, theirs] = await twoOwnersOfCvs(world);
      const answer = await mine.cv.list();
      expect(answer).toMatchObject({ ok: true, value: { cvs: [{ id: mine.id }] } });
      expect(JSON.stringify(answer)).not.toContain(theirs.id);
    },
    get: async (world) => {
      const [mine, theirs] = await twoOwnersOfCvs(world);
      expect(await mine.cv.get({ id: theirs.id })).toEqual(NOT_FOUND);
    },
    create: async (world) => {
      const [mine, theirs] = await twoOwnersOfCvs(world);
      await mine.cv.create({ name: "New", language: "en", targetRoleId: null });
      expect(await theirs.cv.list()).toMatchObject({ value: { cvs: [{ id: theirs.id }] } });
    },
    update: async (world) => {
      const [mine, theirs] = await twoOwnersOfCvs(world);
      expect(await mine.cv.update({ id: theirs.id, name: "Taken" })).toEqual(NOT_FOUND);
      expect(await theirs.cv.get({ id: theirs.id })).toMatchObject({ value: { name: "Demo CV" } });
    },
    delete: async (world) => {
      const [mine, theirs] = await twoOwnersOfCvs(world);
      expect(await mine.cv.delete({ id: theirs.id })).toEqual(NOT_FOUND);
      expect(await theirs.cv.get({ id: theirs.id })).toMatchObject({ ok: true });
    },
    setActive: async (world) => {
      const [mine, theirs] = await twoOwnersOfCvs(world);
      expect(await mine.cv.setActive({ id: theirs.id })).toEqual(NOT_FOUND);
      expect(await mine.cv.get({ id: mine.id })).toMatchObject({ value: { isActive: true } });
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
  skills: {
    // The curated lists belong to nobody.
    options: async (world) => {
      const [guest, member] = [await makeActor(world), await makeActor(world, "member")];
      const forGuest = await world.core.as(guest).skills.options();
      expect(forGuest).toMatchObject({ ok: true });
      expect(forGuest).toEqual(await world.core.as(member).skills.options());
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
