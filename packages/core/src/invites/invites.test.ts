import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import type { NewInvite } from "../schemas";
import { addAccount, makeActor, makeOwner, makeUser, testCore } from "../testing/index";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const INVALID = { ok: false, error: { code: "invite_invalid" } };
const TOO_MANY = { ok: false, error: { code: "too_many" } };

let addresses = 0;
const newAddress = () => `198.51.100.${++addresses}`;

const GUEST_INVITE: NewInvite = { role: "user", lang: "en", days: 7, maxUses: 1 };

async function start(values: Partial<NewInvite> = {}) {
  const world = testCore(env);
  const { invites, users } = world.core.as(await makeOwner(world)).admin;
  const created = await invites.create({ ...GUEST_INVITE, ...values });
  if (!created.ok) throw new Error(created.error.code);
  const { id, code } = created.value;
  const visitor = world.core.visitor();
  const check = (typed = code, address = newAddress()) =>
    visitor.checkCode({ code: typed, address });
  const claim = (email = "new@example.com") => {
    const userId = world.ids.new();
    return visitor.claim({ inviteId: id, userId, email }).then((result) => ({ userId, result }));
  };
  /** What Better Auth does after a claim: the user, then the way to sign in. */
  const join = async () => {
    const { userId, result } = await claim();
    if (!result.ok) throw new Error(result.error.code);
    await makeUser(world, { id: userId, role: result.value.role });
    await addAccount(world, userId);
    await visitor.settle(userId);
    return userId;
  };
  const listed = async () => {
    const list = await invites.list();
    return list.ok ? list.value.find((one) => one.id === id) : undefined;
  };
  return { ...world, invites, users, visitor, id, code, check, claim, join, listed };
}

test("a code is 20 clear characters in groups of five, and the database doesn't hold it", async () => {
  const { code, listed } = await start();
  expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{5}-){3}[0-9A-HJKMNP-TV-Z]{5}$/);
  const { results } = await env.DB.prepare("SELECT * FROM invite").all();
  const stored = JSON.stringify([results, await listed()]);
  expect(stored).not.toContain(code);
  expect(stored).not.toContain(code.replaceAll("-", ""));
});

test("the code works however it was typed", async () => {
  const { id, code, check } = await start({ lang: "it" });
  const read = code.toLowerCase().replaceAll("-", " ").replaceAll("0", "o").replaceAll("1", "l");
  expect(await check(` ${read} `)).toEqual({ ok: true, value: { inviteId: id, lang: "it" } });
});

test("unknown, expired, revoked and used-up codes get the same answer", async () => {
  const unknown = await start();
  expect(await unknown.check("00000-00000-00000-00000")).toEqual(INVALID);
  expect(await unknown.check("not a code")).toEqual(INVALID);

  const expired = await start({ days: 1 });
  expired.clock.advance(DAY - 1);
  expect(await expired.check()).toMatchObject({ ok: true });
  expired.clock.advance(1);
  expect(await expired.check()).toEqual(INVALID);

  const revoked = await start();
  expect(await revoked.invites.revoke({ id: revoked.id })).toEqual({ ok: true, value: undefined });
  expect(await revoked.check()).toEqual(INVALID);

  const usedUp = await start();
  await usedUp.join();
  expect(await usedUp.check()).toEqual(INVALID);
});

test("two people claiming a single-use invite at the same moment: one gets it", async () => {
  const { claim } = await start();
  const results = (await Promise.all([claim(), claim()])).map(({ result }) => result);
  expect(results).toContainEqual({ ok: true, value: { role: "user" } });
  expect(results).toContainEqual(INVALID);
});

test("an invite for three people takes three", async () => {
  const { claim, listed } = await start({ maxUses: 3, role: "member" });
  const claims = await Promise.all([claim(), claim(), claim(), claim()]);
  expect(claims.filter(({ result }) => result.ok)).toHaveLength(3);
  expect(await listed()).toMatchObject({ role: "member", uses: 3, maxUses: 3, status: "used_up" });
});

test("an invite revoked or expired after the code was checked can't be claimed", async () => {
  const revoked = await start();
  await revoked.invites.revoke({ id: revoked.id });
  expect((await revoked.claim()).result).toEqual(INVALID);
  const expired = await start({ days: 1 });
  expired.clock.advance(DAY);
  expect((await expired.claim()).result).toEqual(INVALID);
});

test("a sign-up that created nobody gives the use back, however often it is settled", async () => {
  const { claim, visitor, check } = await start();
  const { userId } = await claim();
  expect(await check()).toEqual(INVALID);
  await visitor.settle(userId);
  await visitor.settle(userId);
  expect(await check()).toMatchObject({ ok: true });
});

test("a user left without a way to sign in is removed, and the use comes back", async () => {
  const world = await start();
  const { userId } = await world.claim();
  await makeUser(world, { id: userId });
  await world.visitor.settle(userId);
  const list = await world.users.list();
  expect(list.ok && list.value.some((one) => one.id === userId)).toBe(false);
  expect(await world.check()).toMatchObject({ ok: true });
});

test("settling a finished sign-up changes nothing", async () => {
  const { join, visitor, listed } = await start();
  const userId = await join();
  await visitor.settle(userId);
  expect(await listed()).toMatchObject({ uses: 1, status: "used_up" });
});

test("a claim that a crash left behind stops counting after ten minutes", async () => {
  const { claim, check, clock, listed } = await start();
  await claim();
  clock.advance(10 * MINUTE - 1);
  expect(await check()).toEqual(INVALID);
  clock.advance(1);
  expect(await check()).toMatchObject({ ok: true });
  expect(await listed()).toMatchObject({ uses: 0, status: "active" });
});

test("a user that a crash left without a way to sign in gives the use back after ten minutes", async () => {
  const world = await start();
  const { userId } = await world.claim();
  await makeUser(world, { id: userId });
  world.clock.advance(10 * MINUTE - 1);
  expect(await world.check()).toEqual(INVALID);
  world.clock.advance(1);
  expect(await world.check()).toMatchObject({ ok: true });
  const list = await world.users.list();
  expect(list.ok && list.value.some((one) => one.id === userId)).toBe(false);
});

test("a use stays spent for good once its user exists", async () => {
  const { join, check, clock } = await start();
  await join();
  clock.advance(DAY);
  expect(await check()).toEqual(INVALID);
});

test("an invite for one address refuses another, and says so", async () => {
  const { claim, visitor, id, ids } = await start({ email: "Ada@Example.com" });
  expect((await claim("someone@example.com")).result).toEqual({
    ok: false,
    error: { code: "invite_email_mismatch" },
  });
  const claimed = await visitor.claim({
    inviteId: id,
    userId: ids.new(),
    email: "ada@example.com",
  });
  expect(claimed).toMatchObject({ ok: true });
});

test("the list says what became of each invite", async () => {
  const active = await start({ days: 30 });
  expect(await active.listed()).toMatchObject({ uses: 0, maxUses: 1, status: "active" });
  const expired = await start({ days: 1 });
  expired.clock.advance(DAY);
  expect(await expired.listed()).toMatchObject({ status: "expired" });
  const revoked = await start();
  await revoked.invites.revoke({ id: revoked.id });
  expect(await revoked.listed()).toMatchObject({ status: "revoked" });
  expect(await revoked.invites.revoke({ id: "nobody" })).toEqual({
    ok: false,
    error: { code: "not_found" },
  });
});

test("five wrong codes in ten minutes block an address, even with the right one", async () => {
  const { check, clock } = await start();
  const address = newAddress();
  for (let wrong = 1; wrong <= 5; wrong++) expect(await check("wrong", address)).toEqual(INVALID);
  expect(await check("wrong", address)).toEqual(TOO_MANY);
  expect(await check(undefined, address)).toEqual(TOO_MANY);
  expect(await check()).toMatchObject({ ok: true });
  clock.advance(10 * MINUTE);
  expect(await check(undefined, address)).toMatchObject({ ok: true });
});

test("twenty wrong codes in a day block an address until the next", async () => {
  const { check, clock } = await start();
  const address = newAddress();
  for (let wrong = 1; wrong <= 20; wrong++) {
    expect(await check("wrong", address)).toEqual(INVALID);
    clock.advance(3 * MINUTE);
  }
  clock.advance(HOUR);
  expect(await check(undefined, address)).toEqual(TOO_MANY);
  clock.advance(DAY);
  expect(await check(undefined, address)).toMatchObject({ ok: true });
});

test("codes that work don't count: ten people can join from one office", async () => {
  const { check } = await start({ maxUses: 10 });
  const address = newAddress();
  for (let person = 1; person <= 10; person++)
    expect(await check(undefined, address)).toMatchObject({ ok: true });
});

test("wrong codes sent all at once don't slip past the limit", async () => {
  const { check } = await start();
  const address = newAddress();
  const answers = await Promise.all(Array.from({ length: 12 }, () => check("wrong", address)));
  expect(
    answers.filter((answer) => !answer.ok && answer.error.code === "invite_invalid"),
  ).toHaveLength(5);
});

test("the addresses of wrong codes are forgotten after a day", async () => {
  const { check, clock } = await start();
  const address = newAddress();
  await check("wrong", address);
  clock.advance(2 * DAY);
  await check("wrong", newAddress());
  const left = await env.DB.prepare("SELECT count(*) AS n FROM invite_check WHERE address = ?")
    .bind(address)
    .first<number>("n");
  expect(left).toBe(0);
});

test("nobody but the owner issues an invite", async () => {
  const world = testCore(env);
  for (const role of ["user", "member"] as const) {
    const { invites } = world.core.as(await makeActor(world, role)).admin;
    expect(await invites.create(GUEST_INVITE)).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
  }
});
