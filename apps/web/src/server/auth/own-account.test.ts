import { hashPassword } from "better-auth/crypto";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { getSignInState } from "./sign-in-state";
import { browser, startAuth, type Browser, type TestAuth } from "./testing/test-auth";
import {
  addUser,
  clearDatabase,
  enrol,
  enterCode,
  linkGitHub,
  ownerPages,
  PASSWORD,
  signIn,
  signInWithGitHub,
  totp,
} from "./testing/users";

const NEW_PASSWORD = "another-horse-battery";
const EMAIL = "ada@example.com";

let app: TestAuth;
let passwordHash: string;
beforeAll(async () => {
  [app, passwordHash] = await Promise.all([startAuth(), hashPassword(PASSWORD)]);
});
afterAll(() => app.stop());
beforeEach(() => clearDatabase(app));

const stateOf = (visitor: Browser) => getSignInState(app.auth, visitor.headers());
const SIGNED_IN = { status: "signed-in" };
const SIGNED_OUT = { status: "signed-out" };

/** Someone with a password, signed in here and on another device. */
async function withPassword(email = EMAIL) {
  await addUser(app, passwordHash, email, "member");
  const [here, elsewhere] = [browser(app), browser(app)];
  for (const device of [here, elsewhere]) await signIn(device, email);
  return { here, elsewhere };
}

/** Someone who joined with GitHub, and has no password. */
async function withGitHub() {
  const { invite } = await ownerPages(app);
  const visitor = browser(app);
  await enterCode(visitor, (await invite({ role: "member" })).code);
  await signInWithGitHub(visitor, EMAIL);
  expect(await stateOf(visitor)).toMatchObject(SIGNED_IN);
  return visitor;
}

/** What `core` does for whoever is signed in. */
async function coreOf(visitor: Browser) {
  const state = await stateOf(visitor);
  if (state.status !== "signed-in") throw new Error("Not signed in");
  return app.core.as(state.actor).account;
}

const NO_KEYS = { access_token: null, refresh_token: null, id_token: null, scope: null };
/** What is kept of GitHub's keys: nothing (ADR 0006). */
async function storedKeys() {
  const { results } = await app.DB.prepare(
    "SELECT access_token, refresh_token, id_token, scope FROM account WHERE provider_id = 'github'",
  ).all();
  return results;
}

const changePassword = (visitor: Browser, currentPassword: string, more: object = {}) =>
  visitor.post("/change-password", { currentPassword, newPassword: NEW_PASSWORD, ...more });

for (const revokeOtherSessions of [undefined, true])
  test(`a new password needs the old one, and ends every other session (${revokeOtherSessions})`, async () => {
    const { here, elsewhere } = await withPassword();
    expect((await changePassword(here, "not-my-password")).status).toBe(400);
    expect(await stateOf(elsewhere), "nothing changed").toMatchObject(SIGNED_IN);
    expect((await changePassword(here, PASSWORD, { revokeOtherSessions })).status).toBe(200);
    expect(await stateOf(here)).toMatchObject(SIGNED_IN);
    expect(await stateOf(elsewhere)).toEqual(SIGNED_OUT);
    expect((await signIn(browser(app), EMAIL)).status).toBe(401);
    expect((await signIn(browser(app), EMAIL, NEW_PASSWORD)).status).toBe(200);
  });

test("the owner stays signed in after changing the password", async () => {
  await addUser(app, passwordHash, "owner@example.com", "admin");
  const owner = browser(app);
  await enrol(owner, "owner@example.com");
  expect((await changePassword(owner, PASSWORD, { revokeOtherSessions: true })).status).toBe(200);
  expect(await stateOf(owner)).toMatchObject({ ...SIGNED_IN, user: { role: "admin" } });
});

test("someone who joined with GitHub can add a password, once and after a recent sign-in", async () => {
  const visitor = await withGitHub();
  const add = (newPassword = NEW_PASSWORD) => visitor.post("/set-password", { newPassword });
  expect((await add("short")).status).toBe(400);
  await app.DB.exec("UPDATE session SET created_at = created_at - 16 * 60000");
  const stale = await add();
  expect(stale.status).toBe(403);
  expect(JSON.parse(stale.text)).toMatchObject({ code: "SIGN_IN_AGAIN" });
  await signInWithGitHub(visitor, EMAIL);
  expect((await add()).status).toBe(200);
  expect((await add("a-third-password")).status).toBe(400);
  expect((await signIn(browser(app), EMAIL, NEW_PASSWORD)).status).toBe(200);
  expect(await (await coreOf(visitor)).signInMethods()).toMatchObject({
    value: { hasPassword: true, hasGitHub: true },
  });
});

test("nobody changes a password or links GitHub without being signed in", async () => {
  await withPassword();
  const stranger = browser(app);
  expect((await changePassword(stranger, PASSWORD)).status).toBe(401);
  expect((await stranger.post("/set-password", { newPassword: NEW_PASSWORD })).status).toBe(401);
  expect((await stranger.post("/link-social", { provider: "github" })).status).toBe(401);
});

test("GitHub can be linked with the same email, and signs in from then on", async () => {
  const { here } = await withPassword();
  // Before that it doesn't, or anyone with that address could take over an unverified account.
  expect((await signInWithGitHub(browser(app), EMAIL)).location).toMatch(/^\/refused\?error=/);
  expect((await linkGitHub(here, EMAIL)).location).toBe("/account");
  const next = browser(app);
  await signInWithGitHub(next, EMAIL);
  expect(await stateOf(next)).toMatchObject({ ...SIGNED_IN, user: { email: EMAIL } });
  expect(await storedKeys()).toEqual([NO_KEYS]);
});

test("linking the same GitHub account again, as from an old tab, keeps no key either", async () => {
  const { here } = await withPassword();
  await linkGitHub(here, EMAIL);
  expect((await linkGitHub(here, EMAIL)).location).toBe("/account");
  expect(await storedKeys()).toEqual([NO_KEYS]);
});

test("linking GitHub needs a recent sign-in", async () => {
  const { here } = await withPassword();
  await app.DB.exec("UPDATE session SET created_at = created_at - 16 * 60000");
  const stale = await here.post("/link-social", { provider: "github" });
  expect(stale.status).toBe(403);
  expect(JSON.parse(stale.text)).toMatchObject({ code: "SIGN_IN_AGAIN" });
});

test("GitHub with another email, or linked to someone else, is refused", async () => {
  const { here } = await withPassword();
  expect((await linkGitHub(here, "octo@example.com")).location).toMatch(
    /^\/account\?error=email_does_not_match/,
  );
  expect((await linkGitHub(here, EMAIL)).location).toBe("/account");
  // The same GitHub account, which has changed its address since.
  const { here: other } = await withPassword("grace@example.com");
  expect((await linkGitHub(other, "grace@example.com")).location).toMatch(
    /^\/account\?error=account_already_linked_to_different_user/,
  );
});

test("an unlinked GitHub account no longer signs in, and doesn't come back by itself", async () => {
  const visitor = await withGitHub();
  const account = await coreOf(visitor);
  expect(await account.unlinkGitHub()).toMatchObject({ ok: false });
  await visitor.post("/set-password", { newPassword: NEW_PASSWORD });
  expect(await account.unlinkGitHub()).toMatchObject({ ok: true });
  // GitHub vouches for this email, so Better Auth would link it again.
  const next = browser(app);
  expect((await signInWithGitHub(next, EMAIL)).location).toMatch(/^\/refused\?error=/);
  expect(await stateOf(next)).toEqual(SIGNED_OUT);
  expect(await account.signInMethods()).toMatchObject({ value: { hasGitHub: false } });
});

test("the owner can't link GitHub", async () => {
  await addUser(app, passwordHash, "owner@example.com", "admin");
  const owner = browser(app);
  await enrol(owner, "owner@example.com");
  expect((await owner.post("/link-social", { provider: "github" })).status).toBe(403);
});

test("a member can turn 2FA off with the password, and stays signed in", async () => {
  const { here } = await withPassword();
  const { totpURI } = await enrol(here, EMAIL);
  expect((await here.post("/two-factor/disable", { password: "wrong-password" })).status).toBe(400);
  const next = browser(app);
  await signIn(next, EMAIL);
  expect(await stateOf(next), "it still asks for a code").toEqual(SIGNED_OUT);
  await next.post("/two-factor/verify-totp", { code: totp(totpURI) });
  expect((await here.post("/two-factor/disable", { password: PASSWORD })).status).toBe(200);
  expect(await stateOf(here)).toMatchObject(SIGNED_IN);
  const last = browser(app);
  await signIn(last, EMAIL);
  expect(await stateOf(last)).toMatchObject(SIGNED_IN);
});

test("after deleting the account, neither way in works any more", async () => {
  const visitor = await withGitHub();
  await visitor.post("/set-password", { newPassword: NEW_PASSWORD });
  expect(await (await coreOf(visitor)).delete({ email: EMAIL })).toMatchObject({ ok: true });
  expect(await stateOf(visitor)).toEqual(SIGNED_OUT);
  const refused = await signIn(browser(app), EMAIL, NEW_PASSWORD);
  expect(refused.status).toBe(401);
  expect(JSON.parse(refused.text)).toMatchObject({ code: "INVALID_EMAIL_OR_PASSWORD" });
  expect((await signInWithGitHub(browser(app), EMAIL)).location).toMatch(/^\/refused\?error=/);
});
