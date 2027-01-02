import { env } from "cloudflare:workers";
import { beforeAll, expect, test } from "vitest";
import type { Actor } from "../access/index";
import { cvCompleteness } from "../cv/completeness";
import { suggestYears } from "../cv/years";
import {
  buildFixtureCatalog,
  catalogStatements,
  changeUser,
  EVERY_JOB,
  makeActor,
  makeCv,
  makeExternal,
  seedVersionOf,
  skillIds,
  testCore,
  type TestCore,
} from "../testing/index";
import { PERSONA } from "./persona";

const DAY = 24 * 60 * 60_000;
const DONE = { ok: true, value: undefined };
const NOT_FOUND = { ok: false, error: { code: "not_found" } };

beforeAll(async () => {
  const { db, clock } = testCore(env);
  const now = new Date(clock.now());
  await db.batch(catalogStatements(db, buildFixtureCatalog({ count: 200, seed: 1, now })));
});

async function newGuest() {
  const world = testCore(env);
  const actor = await makeActor(world);
  const seed = () => world.core.visitor().seedSandbox(actor.userId, "en");
  return { world, actor, seed, ...world.core.as(actor), read: () => readAll(world, actor) };
}

/** What someone sees of their own data, without the IDs. */
async function readAll(world: TestCore, actor: Actor) {
  const { cv, applications, account } = world.core.as(actor);
  const [cvs, list, scope] = await Promise.all([
    cv.list(),
    applications.applyNext(),
    account.scope(),
  ]);
  if (!cvs.ok || !list.ok || !scope.ok) throw new Error("Nothing to read");
  const [first] = cvs.value.cvs;
  const full = first && (await cv.get({ id: first.id }));
  return {
    names: cvs.value.cvs.map(({ name, isActive }) => ({ name, isActive })),
    skills: full?.ok
      ? full.value.skills.map(({ label, years, level }) => ({ label: label.en, years, level }))
      : [],
    role: first?.role?.en ?? null,
    jobs: list.value.waiting.map(({ job }) => job?.id),
    matches: list.value.waiting.map(({ job }) => job?.match?.percent ?? null),
    scope: scope.value,
  };
}

test("rich: a new guest has the persona's CV and the five best matches of the first page", async () => {
  const { seed, read, jobs } = await newGuest();
  expect(await seed()).toBe(true);
  const mine = await read();
  expect(mine).toMatchObject({
    names: [
      { name: "Software Engineer · EN (demo)", isActive: true },
      { name: "Software Engineer · IT (demo)", isActive: false },
    ],
    role: "Software Engineer",
    scope: { remote: true, italy: true },
  });
  expect(mine.skills).toHaveLength(PERSONA.skills.length);
  expect(mine.skills).toContainEqual({ label: "TypeScript", years: 5, level: null });
  expect(mine.skills).toContainEqual({ label: "English", years: null, level: "C1" });
  expect(mine.skills).toContainEqual({ label: "Debugging", years: null, level: null });

  const search = { ...EVERY_JOB, remote: true, italy: true, sort: null, direction: null };
  const list = await jobs.search(search);
  if (!list.ok) throw new Error(list.error.code);
  expect(list.value.total, "the scenario has enough jobs").toBeGreaterThanOrEqual(6);
  expect(mine.jobs).toEqual(list.value.jobs.slice(0, 5).map(({ id }) => id));
  expect(mine.matches.every((percent) => percent !== null && percent > 0)).toBe(true);
  expect(list.value.jobs[0]?.skills.some(({ isOnCv }) => isOnCv)).toBe(true);
});

test("the demo data goes to a guest who has nothing, and to nobody else", async () => {
  const { world, seed, read, cv } = await newGuest();
  await cv.create({ name: "My own", language: "en", targetRoleId: null });
  const before = await read();
  expect(await seed()).toBe(false);
  expect(await read()).toEqual(before);

  const withJob = await newGuest();
  await makeExternal(withJob.world, withJob.actor);
  expect(await withJob.seed()).toBe(false);

  const member = await makeActor(world, "member");
  expect(await world.core.visitor().seedSandbox(member.userId, "en")).toBe(false);
  expect(await world.core.visitor().seedSandbox("nobody", "en")).toBe(false);
  expect((await readAll(world, member)).names).toEqual([]);
});

test("seeding twice at once gives one persona", async () => {
  const { seed, read } = await newGuest();
  expect((await Promise.all([seed(), seed()])).sort()).toEqual([false, true]);
  const { names, jobs } = await read();
  expect(names).toHaveLength(2);
  expect(jobs).toHaveLength(5);
});

test("a seed that breaks halfway leaves nothing, and Load demo data makes up for it", async () => {
  const { seed, read, sandbox } = await newGuest();
  const empty = await read();
  await env.DB.exec(
    "CREATE TRIGGER broken BEFORE INSERT ON application BEGIN SELECT RAISE(ABORT, 'broken'); END",
  );
  try {
    await expect(seed()).rejects.toThrow();
  } finally {
    await env.DB.exec("DROP TRIGGER broken");
  }
  expect(await read()).toEqual(empty);
  expect(await sandbox.status()).toMatchObject({ value: { isSeeded: false, isEmpty: true } });
  expect(await sandbox.load({ lang: "en" })).toEqual(DONE);
  expect((await read()).jobs).toHaveLength(5);
  expect(await sandbox.status()).toMatchObject({ value: { isSeeded: true, isEmpty: false } });
});

test("Load demo data never replaces anything", async () => {
  const { sandbox, cv, read } = await newGuest();
  await cv.create({ name: "My own", language: "en", targetRoleId: null });
  const before = await read();
  expect(await sandbox.load({ lang: "en" })).toEqual({ ok: false, error: { code: "not_empty" } });
  expect(await read()).toEqual(before);
});

test("Reset brings the persona back, whatever the guest changed", async () => {
  const { world, actor, seed, read, sandbox, cv, account, applications } = await newGuest();
  await seed();
  const fresh = await read();
  const list = await cv.list();
  const id = (list.ok && list.value.cvs[0]?.id) || "";
  const [docker = 0] = await skillIds(world, "docker");
  await cv.update({ id, name: "Mine now", removeSkills: [docker] });
  await cv.setActive({ id: await makeCv(world, actor, { name: "Another" }) });
  await account.saveScope({ remote: false, italy: false });
  const saved = await applications.applyNext();
  if (saved.ok) await applications.unsave({ id: saved.value.waiting[0]?.id ?? "" });
  expect(await read()).not.toEqual(fresh);
  expect(await sandbox.reset({ lang: "en" })).toEqual(DONE);
  expect(await read()).toEqual(fresh);
});

test("the persona has a whole CV in both languages, the Italian one cloned and with its consent line", async () => {
  const { world, seed, cv } = await newGuest();
  await seed();
  const whole = await cv.listWhole();
  if (!whole.ok) throw new Error(whole.error.code);
  const [english, italian] = whole.value;
  if (!english?.content || !italian?.content) throw new Error("Two CVs that can be read");
  expect(english).toMatchObject({ language: "en", clonedFrom: null });
  expect(italian).toMatchObject({
    ...{ language: "it", role: english.role, skills: english.skills },
    clonedFrom: { id: english.id },
    needsTranslation: false,
  });
  expect(english.content.privacyConsent).toBe(false);
  expect(italian.content.privacyConsent).toBe(true);

  const today = new Date(world.clock.now()).toISOString().slice(0, 7);
  for (const { content, skills } of [english, italian]) {
    if (!content) continue;
    expect(cvCompleteness(content)).toEqual([]);
    const { experience, projects, certifications, education } = content;
    expect([experience, projects, education, certifications].map((one) => one.length)).toEqual([
      3, 1, 1, 1,
    ]);
    for (const { start } of [...experience, ...projects, ...education])
      expect(start && start <= today).toBe(true);
    for (const { skillIds } of [...experience, ...projects])
      expect(skillIds.length).toBeGreaterThan(1);
    // The years on the CV are those that its jobs come to, so the editor has no better offer.
    for (const { skillId, years } of skills) {
      const suggested = suggestYears(experience, skillId, { today, max: 40 });
      if (suggested) expect(suggested.years).toBe(years);
    }
  }
  // The same jobs at the same time, told in another language.
  const datesOf = (content: typeof english.content) =>
    content.experience.map(({ start, end, skillIds }) => ({ start, end, skillIds }));
  expect(datesOf(italian.content)).toEqual(datesOf(english.content));
  expect(italian.content.summary).not.toBe(english.content.summary);
});

test("the CV in the guest's language is active, at the start and after a reset", async () => {
  const { world, actor, sandbox, read } = await newGuest();
  const activeName = async () => (await read()).names.find(({ isActive }) => isActive)?.name;
  await world.core.visitor().seedSandbox(actor.userId, "it");
  expect(await activeName()).toBe("Software Engineer · IT (demo)");
  await sandbox.reset({ lang: "en" });
  expect(await activeName()).toBe("Software Engineer · EN (demo)");
  await sandbox.reset({ lang: "it" });
  expect(await activeName()).toBe("Software Engineer · IT (demo)");
});

test("Reset gives a guest of the first version the whole persona", async () => {
  const { world, actor, sandbox, cv } = await newGuest();
  await makeCv(world, actor, { name: "Software Engineer · EN (demo)", skills: ["react"] });
  await changeUser(world, actor.userId, { sandboxSeedVersion: 1 });
  expect(await sandbox.reset({ lang: "en" })).toEqual(DONE);
  const whole = await cv.listWhole();
  expect(whole.ok && whole.value.map(({ content }) => content?.experience.length)).toEqual([3, 3]);
  expect(await seedVersionOf(world, actor.userId)).toBe(2);
});

test("a reset that fails loses nothing", async () => {
  const { seed, read, sandbox, cv } = await newGuest();
  await seed();
  await cv.create({ name: "My own", language: "en", targetRoleId: null });
  const before = await read();
  await env.DB.exec(
    "CREATE TRIGGER broken BEFORE INSERT ON application BEGIN SELECT RAISE(ABORT, 'broken'); END",
  );
  try {
    await expect(sandbox.reset({ lang: "en" })).rejects.toThrow();
  } finally {
    await env.DB.exec("DROP TRIGGER broken");
  }
  expect(await read()).toEqual(before);
});

test("Reset works five times a day", async () => {
  const { world, sandbox } = await newGuest();
  const answers = await Promise.all(Array.from({ length: 7 }, () => sandbox.reset({ lang: "en" })));
  expect(answers.filter(({ ok }) => ok)).toHaveLength(5);
  expect(await sandbox.reset({ lang: "en" })).toEqual({
    ok: false,
    error: { code: "reset_limit" },
  });
  world.clock.advance(DAY);
  expect(await sandbox.reset({ lang: "en" })).toEqual(DONE);
});

test("members and the owner have no sandbox, whatever their session still says", async () => {
  const world = testCore(env);
  const member = await makeActor(world, "member");
  const { sandbox } = world.core.as(member);
  const english = { lang: "en" } as const;
  for (const call of [sandbox.status, sandbox.load, sandbox.reset, sandbox.dismissWelcome])
    expect(await call(english)).toEqual(NOT_FOUND);

  // Made a member a moment ago, in another tab's request.
  const guest = await newGuest();
  const cvId = await makeCv(guest.world, guest.actor, { name: "Real" });
  await changeUser(guest.world, guest.actor.userId, { role: "member" });
  const { status, load, reset, dismissWelcome } = guest.sandbox;
  for (const call of [status, load, reset, dismissWelcome])
    expect(await call(english)).toEqual(NOT_FOUND);
  expect(await guest.cv.get({ id: cvId })).toMatchObject({ ok: true });
});

test("the welcome note shows until it is dismissed, and a reset doesn't bring it back", async () => {
  const { world, seed, sandbox } = await newGuest();
  const isWelcome = async () => {
    const status = await sandbox.status();
    return status.ok && status.value.isWelcomeOpen;
  };
  expect(await isWelcome(), "it speaks of demo data, so not before there is any").toBe(false);
  await seed();
  expect(await isWelcome()).toBe(true);
  expect(await sandbox.dismissWelcome()).toEqual(DONE);
  expect(await isWelcome()).toBe(false);
  await sandbox.reset({ lang: "en" });
  expect(await isWelcome()).toBe(false);
  world.clock.advance(DAY);
  expect(await isWelcome()).toBe(false);
});

test("the day of deletion is 30 days after the last visit", async () => {
  const { world, actor, sandbox } = await newGuest();
  const lastActiveAt = new Date("2026-06-15T10:00:00Z");
  await changeUser(world, actor.userId, { lastActiveAt });
  expect(await sandbox.status()).toMatchObject({
    value: { deletesOn: new Date("2026-07-15T10:00:00Z") },
  });
});
