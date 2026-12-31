import { hashPassword } from "better-auth/crypto";
import { afterAll, beforeAll, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { getSignInState } from "./sign-in-state";
import { browser, startAuth, type Browser, type TestAuth } from "./testing/test-auth";
import {
  addUser,
  clearDatabase,
  enrol,
  enterCode,
  ownerPages,
  PASSWORD,
  signIn,
  signInWithGitHub,
  totp,
} from "./testing/users";

const DAY = 24 * 60 * 60_000;
const NEW_PASSWORD = "another-horse-battery";

let app: TestAuth;
let passwordHash: string;
beforeAll(async () => {
  [app, passwordHash] = await Promise.all([startAuth(), hashPassword(PASSWORD)]);
});
afterAll(() => app.stop());
beforeEach(() => clearDatabase(app));

const stateOf = (visitor: Browser) => getSignInState(app.auth, visitor.headers());

async function member(email = "member@example.com") {
  const id = await addUser(app, passwordHash, email, "member");
  const visitor = browser(app);
  await signIn(visitor, email);
  const lastActiveAt = () =>
    app.DB.prepare("SELECT last_active_at FROM user WHERE id = ?")
      .bind(id)
      .first<number>("last_active_at");
  return { id, visitor, email, lastActiveAt, ...(await ownerPages(app)) };
}

const reset = (visitor: Browser, token: string, newPassword = NEW_PASSWORD) =>
  visitor.post("/reset-password", { token, newPassword });

async function linkFor({ users, id }: Awaited<ReturnType<typeof member>>) {
  const link = await users.createResetLink({ id });
  if (!link.ok) throw new Error("No link");
  return link.value.token;
}

test("activity is written once a day, at a visit and not at a password alone", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const { visitor, lastActiveAt } = await member();
  expect(await lastActiveAt()).toBeNull();
  const first = Date.now();
  await visitor.get("/get-session");
  expect(await lastActiveAt()).toBe(first);
  vi.setSystemTime(first + DAY - 1);
  await visitor.get("/get-session");
  expect(await lastActiveAt()).toBe(first);
  vi.setSystemTime(first + DAY);
  await visitor.get("/get-session");
  expect(await lastActiveAt()).toBe(first + DAY);
});

test("a ban ends a session that is open, and the right password no longer helps", async () => {
  const { users, id, visitor, email } = await member();
  expect(await stateOf(visitor)).toMatchObject({ status: "signed-in" });
  await users.ban({ id });
  expect(await stateOf(visitor)).toEqual({ status: "signed-out" });
  expect(JSON.parse((await visitor.get("/get-session")).text)).toBeNull();
  expect((await signIn(browser(app), email)).status).toBe(401);
});

test("a reset link sets a new password once, and ends the open sessions", async () => {
  const someone = await member();
  const token = await linkFor(someone);
  expect((await reset(browser(app), token, "short")).status).toBe(400);
  expect((await reset(browser(app), token)).status).toBe(200);
  expect((await reset(browser(app), token, "a-third-password")).status).toBe(400);
  expect(await stateOf(someone.visitor)).toEqual({ status: "signed-out" });
  expect((await signIn(browser(app), someone.email)).status).toBe(401);
  expect((await signIn(browser(app), someone.email, NEW_PASSWORD)).status).toBe(200);
});

test("a reset link stops working after an hour", async () => {
  const token = await linkFor(await member());
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + DAY / 24 + 1 });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  expect((await reset(browser(app), token)).status).toBe(400);
});

test("a deleted user can't sign in, by password or with GitHub", async () => {
  const { users, id, email } = await member();
  await users.delete({ id });
  expect((await signIn(browser(app), email)).status).toBe(401);

  const { invite, users: list } = await ownerPages(app);
  const visitor = browser(app);
  await enterCode(visitor, (await invite()).code);
  await signInWithGitHub(visitor, "octo@example.com");
  const all = await list.list();
  const octo = all.ok && all.value.find((one) => one.email === "octo@example.com");
  if (!octo) throw new Error("Nobody joined");
  await list.delete({ id: octo.id });
  expect((await signInWithGitHub(browser(app), "octo@example.com")).location).toMatch(
    /^\/refused\?error=/,
  );
});

test("a member who turned on 2FA needs a code from then on", async () => {
  const { visitor, email } = await member();
  const { totpURI } = await enrol(visitor, email);
  const next = browser(app);
  await signIn(next, email);
  expect(await stateOf(next)).toEqual({ status: "signed-out" });
  await next.post("/two-factor/verify-totp", { code: totp(totpURI) });
  expect(await stateOf(next)).toMatchObject({ status: "signed-in", user: { role: "member" } });
});
