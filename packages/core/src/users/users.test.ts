import { env } from "cloudflare:workers";
import { session, user, verification } from "@jobdash/db/schema/auth";
import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import {
  addAccount,
  makeActor,
  makeOwner,
  makePosting,
  makeUser,
  newSource,
  rowsOf,
  runSource,
  testCore,
  useEverything,
} from "../testing/index";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const NOT_FOUND = { ok: false, error: { code: "not_found" } };
const DONE = { ok: true, value: undefined };

async function start() {
  const world = testCore(env);
  const owner = await makeOwner(world);
  const { users, invites } = world.core.as(owner).admin;
  const now = () => new Date(world.clock.now());
  const signIn = (userId: string) => {
    const id = world.ids.new();
    const times = {
      createdAt: now(),
      updatedAt: now(),
      expiresAt: new Date(world.clock.now() + DAY),
    };
    return world.db.insert(session).values({ id, token: id, userId, ...times });
  };
  const sessionsOf = (userId: string) =>
    world.db.select().from(session).where(eq(session.userId, userId));
  const listed = async (id: string) => {
    const list = await users.list();
    return list.ok ? list.value.find((one) => one.id === id) : undefined;
  };
  /** Someone who joined with an invite. */
  const join = async (email?: string) => {
    const invite = await invites.create({ role: "user", lang: "en", days: 30, maxUses: 1, email });
    if (!invite.ok) throw new Error("No invite");
    const { id: inviteId, code } = invite.value;
    const userId = world.ids.new();
    const visitor = world.core.visitor();
    await visitor.claim({ inviteId, userId, email: email ?? "someone@example.com" });
    await makeUser(world, { id: userId });
    await addAccount(world, userId);
    const checkAgain = () => visitor.checkCode({ code, address: userId });
    return { userId, inviteId, checkAgain };
  };
  return { ...world, owner, users, invites, signIn, sessionsOf, listed, join };
}

test("the list shows who each user is, and nothing they made", async () => {
  const { listed, join, users, owner, clock } = await start();
  const { userId, inviteId } = await join();
  expect(await listed(userId)).toEqual({
    id: userId,
    email: `${userId}@example.com`,
    role: "user",
    isBanned: false,
    createdAt: new Date(clock.now()),
    lastActiveAt: null,
    deletesOn: new Date(clock.now() + 30 * DAY),
    invite: { id: inviteId, createdAt: new Date(clock.now()) },
    aiSpending: { day: 0, month: 0 },
  });
  expect(JSON.stringify(await users.list()), "the owner isn't on it").not.toContain(owner.userId);
});

test("a ban ends every session of that user at once, and nobody else's", async () => {
  const world = await start();
  const [{ id }, { id: other }] = [await makeUser(world), await makeUser(world)];
  await Promise.all([world.signIn(id), world.signIn(id), world.signIn(other)]);
  expect(await world.users.ban({ id })).toEqual(DONE);
  expect(await world.sessionsOf(id)).toEqual([]);
  expect(await world.sessionsOf(other)).toHaveLength(1);
  expect(await world.listed(id)).toMatchObject({ isBanned: true });
  // One that a sign-in under way at the ban still made doesn't come back to life.
  await world.signIn(id);
  expect(await world.users.unban({ id })).toEqual(DONE);
  expect(await world.sessionsOf(id)).toEqual([]);
  expect(await world.listed(id)).toMatchObject({ isBanned: false });
});

test("a role changes between guest and member, and a new guest starts as just active", async () => {
  const world = await start();
  const { id } = await makeUser(world);
  expect(await world.users.setRole({ id, role: "member" })).toEqual(DONE);
  expect(await world.listed(id)).toMatchObject({ role: "member", lastActiveAt: null });
  world.clock.advance(DAY);
  expect(await world.users.setRole({ id, role: "user" })).toEqual(DONE);
  const lastActiveAt = new Date(world.clock.now());
  expect(await world.listed(id)).toMatchObject({ role: "user", lastActiveAt });
});

test("nothing here can make, change or remove an owner", async () => {
  const world = await start();
  await world.signIn(world.owner.userId);
  const id = world.owner.userId;
  const read = () => world.db.select().from(user).where(eq(user.id, id));
  const before = await read();
  expect(await world.users.ban({ id })).toEqual(NOT_FOUND);
  expect(await world.users.setRole({ id, role: "member" })).toEqual(NOT_FOUND);
  expect(await world.users.createResetLink({ id })).toEqual(NOT_FOUND);
  expect(await world.users.delete({ id })).toEqual(NOT_FOUND);
  expect(await read()).toEqual(before);
  expect(await world.sessionsOf(id)).not.toEqual([]);
});

test("someone who doesn't exist can't be changed", async () => {
  const { users } = await start();
  const id = "nobody";
  expect(await users.ban({ id })).toEqual(NOT_FOUND);
  expect(await users.unban({ id })).toEqual(NOT_FOUND);
  expect(await users.setRole({ id, role: "member" })).toEqual(NOT_FOUND);
  expect(await users.createResetLink({ id })).toEqual(NOT_FOUND);
  expect(await users.delete({ id })).toEqual(NOT_FOUND);
});

test("a reset link lasts an hour, and a new one replaces it", async () => {
  const world = await start();
  const { id } = await makeUser(world);
  const first = await world.users.createResetLink({ id });
  const second = await world.users.createResetLink({ id });
  if (!first.ok || !second.ok) throw new Error("No link");
  expect(first.value.token).not.toBe(second.value.token);
  expect(second.value.token).toMatch(/^[0-9A-Z]{32}$/);
  const rows = await world.db.select().from(verification).where(eq(verification.value, id));
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    identifier: `reset-password:${second.value.token}`,
    expiresAt: new Date(world.clock.now() + HOUR),
  });
});

test("a sandbox reset changes the guest's CVs, saved jobs and settings, and no other table", async () => {
  const world = await start();
  const { userId } = await world.join();
  await world.signIn(userId);
  await runSource(world, newSource(), [makePosting()]);
  const actor = { userId, role: "user", twoFactorPassed: true } as const;
  const signedInAt = new Date(world.clock.now());
  const cvId = await useEverything(world, { ...actor, signedInAt });
  const read = async () => {
    const [found] = await world.db.select().from(user).where(eq(user.id, userId));
    return { ...(await rowsOf(world, userId, cvId)), user: [found] };
  };
  const before = await read();
  expect(await world.core.as({ ...actor, signedInAt }).sandbox.reset({ lang: "en" })).toEqual(DONE);
  const after: Record<string, unknown> = await read();
  const replaced = [
    "application",
    "application_event",
    "cv_snapshot",
    "cv",
    "cv_skill",
    "user_pref",
  ];
  const counted = { sandboxResetsOn: expect.any(String) as unknown, sandboxResets: 1 };
  // So `ai_usage` is covered from the day it exists: `useEverything` has to fill it (issue #13).
  for (const [table, rows] of Object.entries(before)) {
    expect(rows, `an empty ${table} would prove nothing`).not.toEqual([]);
    if (table === "user") expect(after[table]).toEqual([{ ...before.user[0], ...counted }]);
    else if (replaced.includes(table)) expect(after[table], table).not.toEqual(rows);
    else expect(after[table], table).toEqual(rows);
  }
});

test("deleting a user leaves no trace of them, and their invite stays used up", async () => {
  const world = await start();
  const email = `${world.ids.new()}@example.com`;
  const { userId, inviteId, checkAgain } = await world.join(email);
  await world.signIn(userId);
  await runSource(world, newSource(), [makePosting()]);
  const cvId = await useEverything(world, {
    ...{ userId, role: "user", twoFactorPassed: true },
    signedInAt: new Date(world.clock.now()),
  });
  // A table that is empty here would prove nothing below: a new one needs a row in `useEverything`.
  for (const [table, rows] of Object.entries(await rowsOf(world, userId, cvId)))
    expect(rows, table).not.toEqual([]);
  const other = await makeActor(world);
  const otherCvId = await useEverything(world, other);
  const kept = await rowsOf(world, other.userId, otherCvId);
  await world.users.createResetLink({ id: userId });
  const pending = { value: userId, expiresAt: new Date(world.clock.now() + HOUR) };
  const times = { createdAt: new Date(world.clock.now()), updatedAt: new Date(world.clock.now()) };
  await world.db.insert(verification).values([
    { id: world.ids.new(), identifier: `sign-in-${userId}`, ...pending, ...times },
    {
      id: world.ids.new(),
      identifier: `2fa-attempts-sign-in-${userId}`,
      ...pending,
      value: "1",
      ...times,
    },
  ]);

  expect(await world.users.delete({ id: userId })).toEqual(DONE);

  const { results } = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '%job_fts%' AND name NOT LIKE '\\_cf%' ESCAPE '\\'",
  ).all<{ name: string }>();
  for (const { name } of results) {
    const rows = JSON.stringify((await env.DB.prepare(`SELECT * FROM "${name}"`).all()).results);
    // Test IDs are numbered, so "t1-3" is also the start of "t1-31".
    expect(rows, name).not.toMatch(new RegExp(`${userId}(?!\\d)`));
    expect(rows, name).not.toContain(email);
    expect(rows, name).not.toMatch(new RegExp(`${cvId}(?!\\d)`));
  }
  expect(await rowsOf(world, other.userId, otherCvId), "someone else's data").toEqual(kept);
  world.clock.advance(DAY);
  expect(await checkAgain()).toMatchObject({ ok: false });
  const list = await world.invites.list();
  expect(list.ok && list.value.find(({ id }) => id === inviteId)).toMatchObject({
    status: "used_up",
    email: null,
  });
});
