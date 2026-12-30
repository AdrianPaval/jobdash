import { inspect } from "node:util";
import { hashPassword } from "better-auth/crypto";
import { afterAll, beforeAll, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { getSignInState } from "./sign-in-state";
import { browser, startAuth, type Browser, type TestAuth } from "./testing/test-auth";
import {
  addUser,
  captureConsole,
  clearDatabase,
  enrol,
  PASSWORD,
  signIn,
  signInWithGitHub,
  totp,
} from "./testing/users";

const HOUR = 3_600_000;
const OWNER = "owner@example.com";

let app: TestAuth;
let hash: string;
beforeAll(async () => {
  [app, hash] = await Promise.all([startAuth(), hashPassword(PASSWORD)]);
});
afterAll(() => app.stop());
beforeEach(() => clearDatabase(app));

const stateOf = (visitor: Browser) => getSignInState(app.auth, visitor.headers());
const statusOf = async (visitor: Browser) => (await stateOf(visitor)).status;

async function signInWithCode(visitor: Browser, totpURI: string) {
  await signIn(visitor, OWNER);
  return visitor.post("/two-factor/verify-totp", { code: totp(totpURI) });
}

test("a visitor is signed out", async () => {
  expect(await stateOf(browser(app))).toEqual({ status: "signed-out" });
});

test("a guest and a member are signed in with their password alone", async () => {
  for (const role of ["user", "member"] as const) {
    const id = await addUser(app, hash, `${role}@example.com`, role);
    const visitor = browser(app);
    await signIn(visitor, `${role}@example.com`);
    expect(await stateOf(visitor)).toEqual({
      status: "signed-in",
      user: { id, email: `${role}@example.com`, role },
      actor: { userId: id, role, twoFactorPassed: false, signedInAt: expect.any(Date) as Date },
    });
  }
});

test("the owner must set up 2FA before being signed in", async () => {
  const id = await addUser(app, hash, OWNER, "admin");
  const owner = browser(app);
  await signIn(owner, OWNER);
  expect(await stateOf(owner)).toEqual({ status: "must-set-up-2fa" });
  await enrol(owner, OWNER);
  expect(await stateOf(owner)).toEqual({
    status: "signed-in",
    user: { id, email: OWNER, role: "admin" },
    actor: {
      userId: id,
      role: "admin",
      twoFactorPassed: true,
      signedInAt: expect.any(Date) as Date,
    },
  });
});

test("the owner's password alone signs nobody in; a code or a backup code completes it", async () => {
  await addUser(app, hash, OWNER, "admin");
  const { totpURI, backupCodes } = await enrol(browser(app), OWNER);

  const withCode = browser(app);
  await signIn(withCode, OWNER);
  expect(await statusOf(withCode)).toBe("signed-out");
  await withCode.post("/two-factor/verify-totp", { code: totp(totpURI) });
  expect(await statusOf(withCode)).toBe("signed-in");

  const withBackupCode = browser(app);
  await signIn(withBackupCode, OWNER);
  await withBackupCode.post("/two-factor/verify-backup-code", { code: backupCodes[0] });
  expect(await statusOf(withBackupCode)).toBe("signed-in");
});

test("a session from before 2FA was set up elsewhere stops counting", async () => {
  await addUser(app, hash, OWNER, "admin");
  const early = browser(app);
  await signIn(early, OWNER);
  await enrol(browser(app), OWNER);
  expect(await statusOf(early)).toBe("signed-out");
});

for (const enrolled of [false, true]) {
  test(`the owner's password alone gives no power over the account ${enrolled ? "after" : "before"} 2FA is set up`, async () => {
    await addUser(app, hash, OWNER, "admin");
    const early = browser(app);
    await signIn(early, OWNER);
    const { backupCodes = [] } = enrolled ? await enrol(browser(app), OWNER) : {};
    for (const path of [
      "/two-factor/get-totp-uri",
      "/two-factor/generate-backup-codes",
      "/two-factor/disable",
      "/update-user",
      "/revoke-sessions",
      ...(enrolled ? ["/two-factor/enable", "/two-factor/verify-totp"] : []),
    ]) {
      const { status } = await early.post(path, { password: PASSWORD, name: "Mallory", code: "1" });
      expect(status, path).toBe(403);
    }
    expect((await early.get("/list-sessions")).status).toBe(403);
    if (!enrolled) return;
    const owner = browser(app);
    await signIn(owner, OWNER);
    await owner.post("/two-factor/verify-backup-code", { code: backupCodes[0] });
    expect(await statusOf(owner), "the saved codes still work").toBe("signed-in");
  });
}

test("a browser with an outdated session can sign in again with a code", async () => {
  await addUser(app, hash, OWNER, "admin");
  const early = browser(app);
  await signIn(early, OWNER);
  const { totpURI } = await enrol(browser(app), OWNER);
  await signInWithCode(early, totpURI);
  expect(await statusOf(early)).toBe("signed-in");
});

test("a browser can't mark its own session as having passed 2FA", async () => {
  await addUser(app, hash, OWNER, "admin");
  const owner = browser(app);
  await signIn(owner, OWNER);
  await owner.post("/update-session", { twoFactorPassed: true });
  expect(await statusOf(owner)).toBe("must-set-up-2fa");
});

test("a device can't be trusted to skip the code", async () => {
  await addUser(app, hash, OWNER, "admin");
  const { totpURI, backupCodes } = await enrol(browser(app), OWNER);
  const owner = browser(app);
  await signIn(owner, OWNER);
  for (const [path, code] of [
    ["/two-factor/verify-totp", totp(totpURI)],
    ["/two-factor/verify-backup-code", backupCodes[0]],
  ] as const) {
    expect((await owner.post(path, { code, trustDevice: true })).status).toBe(400);
  }
  expect(await statusOf(owner)).toBe("signed-out");
});

test("the owner can't turn 2FA off, and a member can", async () => {
  await addUser(app, hash, OWNER, "admin");
  await addUser(app, hash, "member@example.com", "member");
  const [owner, member] = [browser(app), browser(app)];
  await enrol(owner, OWNER);
  await enrol(member, "member@example.com");
  expect((await owner.post("/two-factor/disable", { password: PASSWORD })).status).toBe(403);
  expect((await member.post("/two-factor/disable", { password: PASSWORD })).status).toBe(200);
});

test("the owner can't sign in through GitHub, which would skip the code", async () => {
  const id = await addUser(app, hash, OWNER, "admin");
  await enrol(browser(app), OWNER);
  await app.DB.exec(
    `INSERT INTO account (id, account_id, provider_id, user_id, created_at, updated_at) VALUES ('gh', '1', 'github', '${id}', 1, 1)`,
  );
  const visitor = browser(app);
  const { location } = await signInWithGitHub(visitor, OWNER);
  expect(location ?? "").toMatch(/^\/refused\?error=/);
  expect(await statusOf(visitor)).toBe("signed-out");
});

test("a ban signs the user out", async () => {
  await addUser(app, hash, "guest@example.com");
  const guest = browser(app);
  await signIn(guest, "guest@example.com");
  await app.DB.exec("UPDATE user SET banned = 1");
  expect(await statusOf(guest)).toBe("signed-out");
});

test("the owner is signed out after 12 hours, however active", async () => {
  await addUser(app, hash, OWNER, "admin");
  const start = Date.now();
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  try {
    const { totpURI } = await enrol(browser(app), OWNER);
    const owner = browser(app);
    await signInWithCode(owner, totpURI);
    vi.setSystemTime(start + 11.9 * HOUR);
    await owner.get("/get-session");
    expect(await statusOf(owner)).toBe("signed-in");
    vi.setSystemTime(start + 12.1 * HOUR);
    expect(await statusOf(owner)).toBe("signed-out");
  } finally {
    vi.useRealTimers();
  }
});

test("a guest stays signed in for 7 days after the last visit", async () => {
  await addUser(app, hash, "guest@example.com");
  const start = Date.now();
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  try {
    const guest = browser(app);
    await signIn(guest, "guest@example.com");
    vi.setSystemTime(start + 6 * 24 * HOUR);
    await guest.get("/get-session");
    vi.setSystemTime(start + 12 * 24 * HOUR);
    expect(await statusOf(guest)).toBe("signed-in");
    vi.setSystemTime(start + 14 * 24 * HOUR);
    expect(await statusOf(guest)).toBe("signed-out");
  } finally {
    vi.useRealTimers();
  }
});

test("a database error in the check doesn't carry the session token", async () => {
  const broken = await startAuth();
  onTestFinished(() => broken.stop());
  await addUser(broken, hash, "guest@example.com");
  const guest = browser(broken);
  await signIn(guest, "guest@example.com");
  const token = await broken.DB.prepare("SELECT token FROM session").first<string>("token");
  await broken.DB.exec("ALTER TABLE session RENAME TO gone");
  const lines = captureConsole();
  const error: unknown = await getSignInState(broken.auth, guest.headers()).catch(
    (e: unknown) => e,
  );
  expect(error instanceof Error).toBeTruthy();
  expect(token && !(inspect(error, { depth: 9 }) + lines.join("\n")).includes(token)).toBeTruthy();
});
