import { hashPassword } from "better-auth/crypto";
import { afterAll, beforeAll, beforeEach, expect, onTestFinished, test } from "vitest";
import { browser, startAuth, type TestAuth } from "./testing/test-auth";
import {
  addUser,
  captureConsole,
  clearDatabase,
  enrol,
  ownerPages,
  PASSWORD,
  signIn,
  signInWithGitHub,
} from "./testing/users";

const INVITE_REQUIRED = {
  code: "INVITE_REQUIRED",
  message: "You need an invite to create an account.",
};

let app: TestAuth;
let passwordHash: string;
beforeAll(async () => {
  [app, passwordHash] = await Promise.all([startAuth(), hashPassword(PASSWORD)]);
});
afterAll(() => app.stop());
beforeEach(() => clearDatabase(app));

const countUsers = () => app.DB.prepare("SELECT count(*) AS n FROM user").first<number>("n");

test("sign-up by email is refused", async () => {
  const answer = await browser(app).post("/sign-up/email", {
    name: "Stranger",
    email: "stranger@example.com",
    password: PASSWORD,
  });
  expect(answer.status).toBe(403);
  expect(JSON.parse(answer.text)).toEqual(INVITE_REQUIRED);
  expect(await countUsers()).toBe(0);
});

test("sign-up doesn't reveal that an email has an account", async () => {
  await addUser(app, passwordHash, "known@example.com");
  const answer = await browser(app).post("/sign-up/email", {
    name: "Stranger",
    email: "known@example.com",
    password: PASSWORD,
  });
  expect(answer.status).toBe(403);
  expect(JSON.parse(answer.text)).toEqual(INVITE_REQUIRED);
});

test("sign-up through GitHub is refused", async () => {
  const answer = await signInWithGitHub(browser(app), "stranger@example.com");
  expect(answer.location ?? "").toMatch(/^\/refused\?error=INVITE_REQUIRED&/);
  expect(await countUsers()).toBe(0);
});

test("a wrong password, an unknown email and a banned user get the same answer", async () => {
  await addUser(app, passwordHash, "ok@example.com");
  await addUser(app, passwordHash, "banned@example.com");
  await app.DB.exec("UPDATE user SET banned = 1 WHERE email = 'banned@example.com'");
  const answers = [
    await signIn(browser(app), "ok@example.com", "a-wrong-password"),
    await signIn(browser(app), "nobody@example.com"),
    await signIn(browser(app), "banned@example.com"),
  ];
  for (const { status, text } of answers) {
    expect(status).toBe(401);
    expect(text).toBe('{"message":"Invalid email or password","code":"INVALID_EMAIL_OR_PASSWORD"}');
  }
});

test("a ban that has run out no longer blocks sign-in", async () => {
  await addUser(app, passwordHash, "back@example.com");
  await app.DB.exec(
    "UPDATE user SET banned = 1, ban_expires = 1000 WHERE email = 'back@example.com'",
  );
  expect((await signIn(browser(app), "back@example.com")).status).toBe(200);
});

test("no request can create an account as owner, even from our own server code", async () => {
  await expect(
    app.auth.api.createUser({
      body: { name: "Second", email: "second@example.com", password: PASSWORD, role: "admin" },
    }),
  ).rejects.toMatchObject({ message: INVITE_REQUIRED.message });
  expect(await countUsers()).toBe(0);
});

for (const path of [
  "/admin/impersonate-user",
  "/admin/stop-impersonating",
  "/admin/set-role",
  "/admin/create-user",
  "/admin/update-user",
  "/admin/set-user-password",
  "/admin/remove-user",
  "/admin/ban-user",
]) {
  test(`${path} doesn't exist over HTTP`, async () => {
    expect((await browser(app).post(path, { userId: "x" })).status).toBe(404);
  });
}

test("deleting a user leaves no row behind", async () => {
  const id = await addUser(app, passwordHash, "leaving@example.com", "member");
  const { users } = await ownerPages(app);
  const member = browser(app);
  await enrol(member, "leaving@example.com");
  // A sign-in left waiting for its code, on another device.
  await signIn(browser(app), "leaving@example.com");

  const tables = ["session", "account", "two_factor", "verification"];
  const countRows = (table: string) =>
    app.DB.prepare(`SELECT count(*) AS n FROM ${table}`).first<number>("n");
  for (const table of tables) expect(await countRows(table), `${table} before`).not.toBe(0);

  await users.delete({ id });
  for (const table of tables) expect(await countRows(table), `${table} after`).toBe(0);
  expect(await countUsers(), "the owner").toBe(1);
});

for (const path of [
  "/change-password",
  "/delete-user",
  "/delete-user/callback",
  "/link-social",
  "/unlink-account",
  "/request-password-reset",
]) {
  test(`${path} stays closed until the account page exists`, async () => {
    expect((await browser(app).post(path)).status).toBe(404);
  });
}

test("guessing passwords quickly gets blocked", async () => {
  const visitor = browser(app);
  const statuses = [];
  for (let attempt = 1; attempt <= 4; attempt++)
    statuses.push((await signIn(visitor, "nobody@example.com", "guess")).status);
  expect(statuses).toEqual([401, 401, 401, 429]);
  expect((await signIn(browser(app), "nobody@example.com", "guess")).status).toBe(401);
});

test("a database error doesn't put the email in the logs", async () => {
  const broken = await startAuth();
  onTestFinished(() => broken.stop());
  await broken.DB.exec("ALTER TABLE user RENAME TO gone");
  const lines = captureConsole();
  const answer = await signIn(browser(broken), "private@example.com");
  expect(answer.status).toBe(500);
  expect(lines.length, "the failure is logged").not.toBe(0);
  expect(lines.join("\n") + answer.text).not.toMatch(/private@example\.com/);
});
