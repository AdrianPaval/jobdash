import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import { addAccount, changeUser, makeActor, makeOwner, testCore } from "../testing/index";

const DONE = { ok: true, value: undefined };
const refused = (code: string) => ({ ok: false, error: { code } });

test("GitHub can be unlinked while there is a password, and never as the last way in", async () => {
  const world = testCore(env);
  const actor = await makeActor(world);
  const { account } = world.core.as(actor);
  await addAccount(world, actor.userId, "github");
  expect(await account.unlinkGitHub()).toEqual(refused("last_sign_in_method"));
  expect(await account.signInMethods()).toEqual({
    ok: true,
    value: { hasPassword: false, hasGitHub: true, hasTwoFactor: false },
  });
  await addAccount(world, actor.userId);
  // Two at once: both find it gone, and the password stays.
  const both = await Promise.all([account.unlinkGitHub(), account.unlinkGitHub()]);
  expect(both).toEqual([DONE, DONE]);
  expect(await account.signInMethods()).toMatchObject({
    value: { hasPassword: true, hasGitHub: false },
  });
});

test("an account is deleted only with its own email, however it is written", async () => {
  const world = testCore(env);
  const actor = await makeActor(world, "member");
  const { account } = world.core.as(actor);
  const email = `${actor.userId}@example.com`;
  expect(await account.delete({ email: `not-${email}` })).toEqual(refused("wrong_email"));
  expect(await account.delete({ email: ` ${email.toUpperCase()} ` })).toEqual(DONE);
  expect(await account.delete({ email })).toEqual(refused("wrong_email"));
});

test("the owner can't delete their own account, whatever their session says", async () => {
  const world = testCore(env);
  const owner = await makeOwner(world);
  const email = `${owner.userId}@example.com`;
  expect(await world.core.as(owner).account.delete({ email })).toEqual(refused("not_found"));
  const { userId, signedInAt } = owner;
  const asMember = { userId, signedInAt, role: "member", twoFactorPassed: true } as const;
  expect(await world.core.as(asMember).account.delete({ email })).toEqual(refused("wrong_email"));
  expect(await world.core.as(owner).admin.users.list()).toMatchObject({ ok: true });
  await expect(changeUser(world, userId, { lastActiveAt: null })).resolves.toBeUndefined();
  expect((await makeOwner(world)).userId).toBe(userId);
});
