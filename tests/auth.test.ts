import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { inspect } from "node:util";
import { hashPassword } from "better-auth/crypto";
import { browser, startAuth, type TestAuth } from "./support/test-auth.ts";
import { totp } from "./support/totp.ts";
import { addUser, clearDatabase, PASSWORD, signIn, signInWithGitHub } from "./support/users.ts";

const INVITE_REQUIRED = {
  code: "INVITE_REQUIRED",
  message: "You need an invite to create an account.",
};

let app: TestAuth;
let passwordHash: string;
before(async () => {
  [app, passwordHash] = await Promise.all([startAuth(), hashPassword(PASSWORD)]);
});
after(() => app.stop());
beforeEach(() => clearDatabase(app));

const countUsers = () => app.DB.prepare("SELECT count(*) AS n FROM user").first<number>("n");

test("sign-up by email is refused", async () => {
  const answer = await browser(app).post("/sign-up/email", {
    name: "Stranger",
    email: "stranger@example.com",
    password: PASSWORD,
  });
  assert.equal(answer.status, 403);
  assert.deepEqual(JSON.parse(answer.text), INVITE_REQUIRED);
  assert.equal(await countUsers(), 0);
});

test("sign-up doesn't reveal that an email has an account", async () => {
  await addUser(app, passwordHash, "known@example.com");
  const answer = await browser(app).post("/sign-up/email", {
    name: "Stranger",
    email: "known@example.com",
    password: PASSWORD,
  });
  assert.equal(answer.status, 403);
  assert.deepEqual(JSON.parse(answer.text), INVITE_REQUIRED);
});

test("sign-up through GitHub is refused", async () => {
  const answer = await signInWithGitHub(browser(app), "stranger@example.com");
  assert.match(answer.location ?? "", /^\/refused\?error=INVITE_REQUIRED&/);
  assert.equal(await countUsers(), 0);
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
    assert.equal(status, 401);
    assert.equal(
      text,
      '{"message":"Invalid email or password","code":"INVALID_EMAIL_OR_PASSWORD"}',
    );
  }
});

test("a ban that has run out no longer blocks sign-in", async () => {
  await addUser(app, passwordHash, "back@example.com");
  await app.DB.exec(
    "UPDATE user SET banned = 1, ban_expires = 1000 WHERE email = 'back@example.com'",
  );
  assert.equal((await signIn(browser(app), "back@example.com")).status, 200);
});

test("no request can create an account as owner, even from our own server code", async () => {
  await assert.rejects(
    app.auth.api.createUser({
      body: { name: "Second", email: "second@example.com", password: PASSWORD, role: "admin" },
    }),
    { message: INVITE_REQUIRED.message },
  );
  assert.equal(await countUsers(), 0);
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
    assert.equal((await browser(app).post(path, { userId: "x" })).status, 404);
  });
}

test("deleting a user leaves no row behind", async () => {
  const id = await addUser(app, passwordHash, "leaving@example.com", "member");
  const member = browser(app);
  await signIn(member, "leaving@example.com");
  const { text } = await member.post("/two-factor/enable", { password: PASSWORD });
  const { totpURI } = JSON.parse(text) as { totpURI: string };
  await member.post("/two-factor/verify-totp", { code: totp(totpURI) });
  // A sign-in left waiting for its code, on another device.
  await signIn(browser(app), "leaving@example.com");

  const rowsAbout = async (table: string) => {
    const { results } = await app.DB.prepare(`SELECT * FROM ${table}`).all();
    return results.filter((row) => JSON.stringify(row).includes(id)).length;
  };
  const tables = ["user", "session", "account", "two_factor", "verification"];
  for (const table of tables) assert.notEqual(await rowsAbout(table), 0, `${table} before`);

  assert.equal((await member.post("/delete-user", { password: PASSWORD })).status, 200);
  for (const table of tables) assert.equal(await rowsAbout(table), 0, `${table} after`);
});

test("guessing passwords quickly gets blocked", async () => {
  const visitor = browser(app);
  const statuses = [];
  for (let attempt = 1; attempt <= 4; attempt++)
    statuses.push((await signIn(visitor, "nobody@example.com", "guess")).status);
  assert.deepEqual(statuses, [401, 401, 401, 429]);
  assert.equal((await signIn(browser(app), "nobody@example.com", "guess")).status, 401);
});

test("a database error doesn't put the email in the logs", async (t) => {
  const broken = await startAuth();
  t.after(() => broken.stop());
  await broken.DB.exec("ALTER TABLE user RENAME TO gone");
  const lines: string[] = [];
  for (const method of ["log", "info", "warn", "error"] as const)
    t.mock.method(console, method, (...args: unknown[]) => lines.push(inspect(args, { depth: 9 })));
  const answer = await signIn(browser(broken), "private@example.com");
  assert.equal(answer.status, 500);
  assert.notEqual(lines.length, 0, "the failure is logged");
  assert.doesNotMatch(lines.join("\n") + answer.text, /private@example\.com/);
});

test("the owner's password can't be changed yet", async () => {
  assert.equal((await browser(app).post("/change-password")).status, 404);
});
