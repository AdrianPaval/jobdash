import { env } from "cloudflare:workers";
import { strFromU8, unzipSync } from "fflate";
import { expect, test } from "vitest";
import type { Move } from "./applications/sent";
import type { UserFacades } from "./facades";
import {
  addAccount,
  EVERY_JOB,
  listAllJobs,
  makeActor,
  makeCv,
  makeExternal,
  makeOwner,
  makePosting,
  makeUser,
  newSource,
  roleId,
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
    const { account, cv } = world.core.as(actor);
    return { account, cv, id: await makeCv(world, actor) };
  };
  return [await withCv(), await withCv()] as const;
};

const twoGuests = async (world: TestCore) =>
  [world.core.as(await makeActor(world)), world.core.as(await makeActor(world))] as const;

const idOf = ({ value }: { value: { id: string } }) => value.id;
/** Two users who saved the same two jobs, in the same order. */
const twoLists = async (world: TestCore) => {
  await runSource(world, newSource(), [makePosting(), makePosting({ title: "Data Analyst" })]);
  const [first, second] = await listAllJobs(world);
  const withList = async () => {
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
      return answer.ok ? answer.value.waiting.map(({ id }) => id) : [];
    };
    return { actor, applications, saved, order };
  };
  return [await withList(), await withList()] as const;
};
/** With the test clock's day, and no CV. */
const SENT = { cvId: null, sentOn: "2026-06-15" };
const SEEN: Move[] = [{ status: "applied", on: SENT.sentOn }];

/** An application that someone else sent. `unchanged` fails if it isn't as it was. */
async function theirSent(world: TestCore) {
  const [{ actor, applications: mine }, { applications: theirs, saved }] = await twoLists(world);
  const [id = ""] = saved;
  await theirs.markSent({ target: { id }, ...SENT });
  const before = await theirs.get({ id });
  const unchanged = async () => {
    expect(before).toMatchObject({ ok: true });
    expect(await theirs.get({ id })).toEqual(before);
  };
  return { id, mine, theirs, actor, unchanged };
}
const CAPS = {
  ...{ globalMonth: 5, extractionDay: 0.1, guestDay: 0.1, guestMonth: 0.5 },
  ...{ memberDay: 0.5, memberMonth: 2, guestPool: 1 },
};
const INVITE = { role: "user", lang: "en", days: 7, maxUses: 1 } as const;

type Admin = UserFacades["admin"];
/**
 * Only the owner gets an answer. A guest and a member get "not found", for an invite and a user that
 * do exist, and change nothing about either.
 */
const ownerOnly =
  (call: (admin: Admin, ids: { inviteId: string; userId: string }) => Promise<unknown>) =>
  async (world: TestCore) => {
    const { admin } = world.core.as(await makeOwner(world));
    const invite = await admin.invites.create(INVITE);
    const { id: userId } = await makeUser(world);
    const ids = { inviteId: invite.ok ? invite.value.id : "", userId };
    const seen = () => Promise.all([admin.invites.list(), admin.users.list(), admin.ai.overview()]);
    for (const role of ["user", "member"] as const) {
      const other = world.core.as(await makeActor(world, role)).admin;
      const before = await seen();
      expect(await call(other, ids)).toEqual(NOT_FOUND);
      expect(await seen()).toEqual(before);
    }
    expect(await call(admin, ids), "the owner").toMatchObject({ ok: true });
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
    signInMethods: async (world) => {
      const [me, them] = [await makeActor(world), await makeActor(world)];
      await addAccount(world, them.userId);
      expect(await world.core.as(me).account.signInMethods()).toMatchObject({
        value: { hasPassword: false },
      });
    },
    unlinkGitHub: async (world) => {
      const [me, them] = [await makeActor(world), await makeActor(world)];
      for (const { userId } of [me, them]) {
        await addAccount(world, userId);
        await addAccount(world, userId, "github");
      }
      expect(await world.core.as(me).account.unlinkGitHub()).toMatchObject({ ok: true });
      expect(await world.core.as(them).account.signInMethods()).toMatchObject({
        value: { hasGitHub: true },
      });
    },
    exportData: async (world) => {
      const [mine, theirs] = await twoOwnersOfCvs(world);
      await theirs.cv.update({ id: theirs.id, name: "Theirs" });
      const answer = await mine.account.exportData();
      if (!answer.ok) throw new Error(answer.error.code);
      const { "export.json": file = new Uint8Array() } = unzipSync(answer.value.zip);
      expect(strFromU8(file)).toContain("Demo CV");
      expect(strFromU8(file)).not.toContain("Theirs");
    },
    delete: async (world) => {
      const [me, them] = [await makeActor(world), await makeActor(world)];
      const { account } = world.core.as(me);
      // The email of someone else deletes neither of the two.
      const answer = await account.delete({ email: `${them.userId}@example.com` });
      expect(answer).toEqual({ ok: false, error: { code: "wrong_email" } });
      expect(await account.delete({ email: `${me.userId}@example.com` })).toMatchObject({
        ok: true,
      });
      const users = await world.core.as(await makeOwner(world)).admin.users.list();
      const ids = users.ok ? users.value.map(({ id }) => id) : [];
      expect(ids).toContain(them.userId);
      expect(ids).not.toContain(me.userId);
    },
  },
  applications: {
    applyNext: async (world) => {
      const [mine, theirs] = await twoLists(world);
      await makeExternal(world, theirs.actor, { externalTitle: "Theirs" });
      const answer = await mine.applications.applyNext();
      expect(await mine.order()).toEqual(mine.saved);
      expect(JSON.stringify(answer)).not.toContain("Theirs");
    },
    saved: async (world) => {
      const [mine, theirs] = await twoLists(world);
      const [id = ""] = theirs.saved;
      await theirs.applications.markSent({ target: { id }, ...SENT });
      const answer = await mine.applications.saved();
      expect(answer).toMatchObject({ ok: true, value: { count: 2, sent: [] } });
      for (const id of theirs.saved) expect(JSON.stringify(answer)).not.toContain(id);
    },
    save: async (world) => {
      const [mine, theirs] = await twoLists(world);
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
      const [mine, theirs] = await twoLists(world);
      for (const id of theirs.saved)
        expect(await mine.applications.unsave({ id, isAsked: true })).toEqual(NOT_FOUND);
      expect(await theirs.order()).toEqual(theirs.saved);
    },
    reorder: async (world) => {
      const [mine, theirs] = await twoLists(world);
      const backwards = [...theirs.saved].reverse();
      expect(await mine.applications.reorder({ ids: backwards })).toEqual(NOT_FOUND);
      await mine.applications.reorder({ ids: [...backwards, ...mine.saved] });
      expect(await theirs.order()).toEqual(theirs.saved);
      expect(await mine.order()).toEqual(mine.saved);
    },
    markSent: async (world) => {
      const [mine, theirs] = await twoLists(world);
      for (const id of theirs.saved)
        expect(await mine.applications.markSent({ target: { id }, ...SENT })).toEqual(NOT_FOUND);
      // A job of ours is everyone's: each has an application of their own to it.
      const [job] = await listAllJobs(world);
      await mine.applications.markSent({ target: { jobId: job?.id ?? 0 }, ...SENT });
      // Nor with someone else's CV.
      const cvId = await makeCv(world, theirs.actor);
      const [, id = ""] = mine.saved;
      const answer = await mine.applications.markSent({ target: { id }, ...SENT, cvId });
      expect(answer).toEqual(NOT_FOUND);
      expect(await theirs.order()).toEqual(theirs.saved);
    },
    addExternal: async (world) => {
      const [mine, theirs] = await twoLists(world);
      const job = { title: "By hand", company: "Fiordo", url: null };
      // Not with someone else's CV.
      const cvId = await makeCv(world, theirs.actor);
      const answer = await mine.applications.addExternal({ ...job, sent: { ...SENT, cvId } });
      expect(answer).toEqual(NOT_FOUND);
      expect(await mine.applications.addExternal({ ...job, sent: null })).toMatchObject({
        ok: true,
      });
      expect(await mine.order()).toHaveLength(3);
      expect(await theirs.order()).toEqual(theirs.saved);
    },
    updateExternal: async (world) => {
      const [mine, theirs] = await twoLists(world);
      const id = await makeExternal(world, theirs.actor);
      const before = await theirs.applications.get({ id });
      const changes = { id, title: "Mine now", company: "Mine", url: null };
      expect(await mine.applications.updateExternal(changes)).toEqual(NOT_FOUND);
      expect(before).toMatchObject({ ok: true });
      expect(await theirs.applications.get({ id })).toEqual(before);
    },
    undoSent: async (world) => {
      const [mine, theirs] = await twoLists(world);
      const [id = ""] = theirs.saved;
      await theirs.applications.markSent({ target: { id }, ...SENT });
      expect(await mine.applications.undoSent({ id })).toEqual(NOT_FOUND);
      expect(await theirs.applications.get({ id })).toMatchObject({ ok: true });
    },
    list: async (world) => {
      const [mine, theirs] = await twoLists(world);
      const [id = ""] = theirs.saved;
      await theirs.applications.markSent({ target: { id }, ...SENT });
      expect(await mine.applications.list({ view: "active" })).toEqual({
        ok: true,
        value: { sent: [], counts: { active: 0, finished: 0 } },
      });
    },
    move: async (world) => {
      const { id, mine, unchanged } = await theirSent(world);
      expect(await mine.move({ id, seen: SEEN, to: "offer", on: SENT.sentOn })).toEqual(NOT_FOUND);
      await unchanged();
    },
    undoMove: async (world) => {
      const { id, mine, theirs } = await theirSent(world);
      const moved = await theirs.move({ id, seen: SEEN, to: "offer", on: SENT.sentOn });
      const eventId = moved.ok ? moved.value.eventId : "";
      expect(await mine.undoMove({ id, eventId, cleared: null })).toEqual(NOT_FOUND);
      expect(await theirs.get({ id })).toMatchObject({ value: { status: "offer" } });
      // Nor through an application of their own.
      const own = (await theirSent(world)).id;
      expect(await theirs.undoMove({ id: own, eventId, cleared: null })).toEqual(NOT_FOUND);
      expect(await theirs.get({ id })).toMatchObject({ value: { status: "offer" } });
    },
    editHistory: async (world) => {
      const { id, mine, unchanged } = await theirSent(world);
      expect(await mine.editHistory({ id, seen: SEEN, days: ["2026-06-01"] })).toEqual(NOT_FOUND);
      await unchanged();
    },
    setNextStep: async (world) => {
      const { id, mine, unchanged } = await theirSent(world);
      const nextStep = { on: "2026-06-20", label: null };
      expect(await mine.setNextStep({ id, nextStep })).toEqual(NOT_FOUND);
      await unchanged();
    },
    get: async (world) => {
      const [mine, theirs] = await twoLists(world);
      const [id = ""] = theirs.saved;
      await theirs.applications.markSent({ target: { id }, ...SENT });
      expect(await mine.applications.get({ id })).toEqual(NOT_FOUND);
    },
    sentCv: async (world) => {
      const [mine, theirs] = await twoLists(world);
      const [id = ""] = theirs.saved;
      const cvId = await makeCv(world, theirs.actor);
      await theirs.applications.markSent({ target: { id }, ...SENT, cvId });
      expect(await theirs.applications.sentCv({ id })).toMatchObject({ ok: true });
      expect(await mine.applications.sentCv({ id })).toEqual(NOT_FOUND);
    },
    changeSentCv: async (world) => {
      const { id, mine, theirs, actor, unchanged } = await theirSent(world);
      const cvId = await makeCv(world, actor);
      expect(await mine.changeSentCv({ id, cvId })).toEqual(NOT_FOUND);
      await unchanged();
      // Nor does anyone record someone else's CV.
      expect(await theirs.changeSentCv({ id, cvId })).toEqual(NOT_FOUND);
      await unchanged();
    },
    setNotes: async (world) => {
      const { id, mine, unchanged } = await theirSent(world);
      expect(await mine.setNotes({ id, notes: "Mine now" })).toEqual(NOT_FOUND);
      await unchanged();
    },
    delete: async (world) => {
      const { id, mine, unchanged } = await theirSent(world);
      expect(await mine.delete({ id })).toEqual(NOT_FOUND);
      await unchanged();
    },
    resortByMatch: async (world) => {
      const [mine, theirs] = await twoLists(world);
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
    listWhole: async (world) => {
      const [mine, theirs] = await twoOwnersOfCvs(world);
      const answer = await mine.cv.listWhole();
      expect(answer).toMatchObject({ ok: true, value: [{ id: mine.id }] });
      expect(JSON.stringify(answer)).not.toContain(theirs.id);
    },
    clone: async (world) => {
      const [mine, theirs] = await twoOwnersOfCvs(world);
      const copy = { name: "Taken", language: "en", targetRoleId: null } as const;
      expect(await mine.cv.clone({ id: theirs.id, ...copy })).toEqual(NOT_FOUND);
      expect(await mine.cv.list()).toMatchObject({ value: { cvs: [{ id: mine.id }] } });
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
  admin: {
    ai: {
      overview: ownerOnly(({ ai }) => ai.overview()),
      setOn: ownerOnly(({ ai }) => ai.setOn({ isOn: false })),
      setCaps: ownerOnly(({ ai }) => ai.setCaps(CAPS)),
    },
    invites: {
      create: ownerOnly(({ invites }) => invites.create(INVITE)),
      list: ownerOnly(({ invites }) => invites.list()),
      revoke: ownerOnly(({ invites }, { inviteId }) => invites.revoke({ id: inviteId })),
    },
    sources: {
      list: ownerOnly(({ sources }) => sources.list()),
      setEnabled: ownerOnly(({ sources }) => sources.setEnabled({ key: "jobicy", isOn: false })),
      purge: async (world) => {
        const key = newSource();
        await runSource(world, key, []);
        await ownerOnly(({ sources }) => sources.purge({ key, name: key }))(world);
      },
    },
    users: {
      list: ownerOnly(({ users }) => users.list()),
      ban: ownerOnly(({ users }, { userId }) => users.ban({ id: userId })),
      unban: ownerOnly(({ users }, { userId }) => users.unban({ id: userId })),
      delete: ownerOnly(({ users }, { userId }) => users.delete({ id: userId })),
      setRole: ownerOnly(({ users }, { userId }) => users.setRole({ id: userId, role: "member" })),
      createResetLink: ownerOnly(({ users }, { userId }) => users.createResetLink({ id: userId })),
    },
  },
  insights: {
    // The numbers are the same for everyone. Only the role it opens on comes from one's own CV.
    market: async (world) => {
      const [mine, theirs] = [await makeActor(world), await makeActor(world)];
      const cvId = await makeCv(world, theirs);
      const targetRoleId = await roleId(world, "data-engineer");
      await world.core.as(theirs).cv.update({ id: cvId, targetRoleId });
      await world.core.system().ingest.aggregate("2026-06-15");
      const scope = { remote: true, italy: true };
      expect(await world.core.as(theirs).insights.market({ scope })).toMatchObject({
        value: { role: { id: targetRoleId }, cv: { cvId, targetRoleId } },
      });
      expect(await world.core.as(mine).insights.market({ scope })).toMatchObject({
        value: { role: null, cv: null },
      });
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
  sandbox: {
    status: async (world) => {
      const [mine, theirs] = await twoGuests(world);
      expect(await theirs.sandbox.load({ lang: "en" })).toMatchObject({ ok: true });
      expect(await mine.sandbox.status()).toMatchObject({
        value: { isSeeded: false, isEmpty: true },
      });
    },
    load: async (world) => {
      const [mine, theirs] = await twoGuests(world);
      await mine.sandbox.load({ lang: "en" });
      expect(await theirs.cv.list()).toMatchObject({ value: { cvs: [] } });
    },
    reset: async (world) => {
      const [mine, theirs] = await twoGuests(world);
      await theirs.sandbox.load({ lang: "en" });
      const before = [await theirs.cv.list(), await theirs.applications.applyNext()];
      expect(await mine.sandbox.reset({ lang: "en" })).toMatchObject({ ok: true });
      expect([await theirs.cv.list(), await theirs.applications.applyNext()]).toEqual(before);
    },
    dismissWelcome: async (world) => {
      const [mine, theirs] = await twoGuests(world);
      await theirs.sandbox.load({ lang: "en" });
      await mine.sandbox.dismissWelcome();
      expect(await theirs.sandbox.status()).toMatchObject({ value: { isWelcomeOpen: true } });
    },
  },
  scoring: {
    marketFit: async (world) => {
      const [mine, theirs] = [await makeActor(world), await makeActor(world)];
      const cvId = await makeCv(world, theirs);
      const input = { cvId, scope: { remote: true, italy: true } };
      expect(await world.core.as(mine).scoring.marketFit(input)).toEqual(NOT_FOUND);
      expect(await world.core.as(theirs).scoring.marketFit(input)).toMatchObject({ ok: true });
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
