import { hashPassword } from "better-auth/crypto";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { getSignInState } from "./sign-in-state";
import { browser, startAuth, type Browser, type TestAuth } from "./testing/test-auth";
import {
  addUser,
  captureConsole,
  clearDatabase,
  enterCode,
  ownerPages,
  PASSWORD,
  signIn,
  signInWithGitHub,
  signUp,
} from "./testing/users";

const INVALID = { code: "INVITE_INVALID", message: "This invite isn't valid." };

let app: TestAuth;
let passwordHash: string;
beforeAll(async () => {
  [app, passwordHash] = await Promise.all([startAuth(), hashPassword(PASSWORD)]);
});
afterAll(() => app.stop());
beforeEach(() => clearDatabase(app));
afterEach(() => app.DB.exec("DROP TRIGGER IF EXISTS broken"));

/** Everyone but the owner, who issued the invites. */
const people = async () =>
  (
    await app.DB.prepare(
      "SELECT email, name, image, role FROM user WHERE role <> 'admin' ORDER BY email",
    ).all()
  ).results;
const stateOf = (visitor: Browser) => getSignInState(app.auth, visitor.headers());

async function invited(values = {}) {
  const pages = await ownerPages(app);
  const invite = await pages.invite(values);
  const visitor = browser(app);
  const checked = await enterCode(visitor, invite.code);
  const usesOf = async () => {
    const list = await pages.invites.list();
    return list.ok ? list.value.find(({ id }) => id === invite.id)?.uses : undefined;
  };
  return { ...pages, ...invite, visitor, checked, usesOf };
}

test("with an invite, a visitor joins by password and is signed in", async () => {
  const { visitor, checked, usesOf } = await invited({ role: "member", lang: "it" });
  expect(checked).toMatchObject({ status: 200, text: '{"lang":"it"}' });
  expect(visitor.headers().get("cookie")).toContain("locale=it");
  expect((await signUp(visitor, "New@Example.com")).status).toBe(200);
  expect(await people()).toEqual([
    { email: "new@example.com", name: "new@example.com", image: null, role: "member" },
  ]);
  expect(await stateOf(visitor)).toMatchObject({ status: "signed-in", user: { role: "member" } });
  expect(await usesOf()).toBe(1);
  expect((await signIn(browser(app), "new@example.com")).status).toBe(200);
});

test("with an invite, a visitor joins with GitHub, and nothing of GitHub's is kept but the link", async () => {
  const { visitor, usesOf } = await invited();
  expect((await signInWithGitHub(visitor, "octo@example.com")).location).toBe("/in");
  expect(await people()).toEqual([
    { email: "octo@example.com", name: "Someone", image: null, role: "user" },
  ]);
  expect(await stateOf(visitor)).toMatchObject({ status: "signed-in", user: { role: "user" } });
  expect(await usesOf()).toBe(1);
  // Again, without an invite: the account is known now.
  expect((await signInWithGitHub(browser(app), "octo@example.com")).location).toBe("/in");
  const account = await app.DB.prepare(
    "SELECT access_token, refresh_token, id_token FROM account WHERE provider_id = 'github'",
  ).first();
  expect(account).toEqual({ access_token: null, refresh_token: null, id_token: null });
});

test("bad codes get one answer, and no ticket", async () => {
  const { code, invites, id } = await invited();
  await invites.revoke({ id });
  for (const wrong of [code, "00000-00000-00000-00000", "x"]) {
    const visitor = browser(app);
    const { status, text } = await enterCode(visitor, wrong);
    expect(status).toBe(400);
    expect(JSON.parse(text)).toEqual(INVALID);
    expect((await signUp(visitor, "new@example.com")).status).toBe(403);
  }
  expect(await people()).toEqual([]);
});

test("guessing codes gets blocked", async () => {
  const visitor = browser(app);
  const statuses = [];
  for (let guess = 1; guess <= 6; guess++) statuses.push((await enterCode(visitor, "x")).status);
  expect(statuses).toEqual([400, 400, 400, 400, 400, 429]);
});

test("two people with the same single-use code at the same moment: one account", async () => {
  const { code, usesOf, visitor: first } = await invited();
  const second = browser(app);
  await enterCode(second, code);
  const answers = await Promise.all([
    signUp(first, "first@example.com"),
    signUp(second, "second@example.com"),
  ]);
  expect(answers.map(({ status }) => status).sort()).toEqual([200, 400]);
  expect(await people()).toHaveLength(1);
  expect(await usesOf()).toBe(1);
});

for (const table of ["user", "account", "session"]) {
  for (const way of ["password", "GitHub"] as const) {
    test(`a sign-up by ${way} that breaks at the ${table} row costs no use it shouldn't`, async () => {
      const { visitor, usesOf } = await invited();
      const join = () =>
        way === "password"
          ? signUp(visitor, "new@example.com")
          : signInWithGitHub(visitor, "new@example.com");
      captureConsole();
      await app.DB.exec(
        `CREATE TRIGGER broken BEFORE INSERT ON ${table} BEGIN SELECT RAISE(ABORT, 'broken'); END`,
      );
      await join();
      // Without a session the account still works, so its use is spent.
      const joined = table === "session" ? 1 : 0;
      expect(await usesOf()).toBe(joined);
      expect(await people()).toHaveLength(joined);

      await app.DB.exec("DROP TRIGGER broken");
      if (joined === 0) await join();
      else if (way === "password") await signIn(visitor, "new@example.com");
      else await signInWithGitHub(visitor, "new@example.com");
      expect(await stateOf(visitor)).toMatchObject({ status: "signed-in" });
      expect(await usesOf()).toBe(1);
    });
  }
}

for (const way of ["password", "GitHub"] as const) {
  const joinBy = (visitor: Browser) =>
    way === "password"
      ? signUp(visitor, "new@example.com")
      : signInWithGitHub(visitor, "new@example.com");
  const rowsIn = (table: string) => app.DB.prepare(`SELECT count(*) AS n FROM ${table}`).first("n");

  const activeLanguage = () =>
    app.DB.prepare(
      "SELECT language FROM cv JOIN user_pref ON user_pref.active_cv_id = cv.id",
    ).first("language");

  test(`a guest who joins by ${way} finds the demo data, and a member an empty account`, async () => {
    const { visitor } = await invited();
    await joinBy(visitor);
    expect(await stateOf(visitor)).toMatchObject({ status: "signed-in", user: { role: "user" } });
    expect([await rowsIn("cv"), await rowsIn("application")]).toEqual([2, 5]);
    expect(await activeLanguage()).toBe("en");

    await clearDatabase(app);
    const { visitor: italian } = await invited({ lang: "it" });
    await joinBy(italian);
    expect(await activeLanguage()).toBe("it");

    await clearDatabase(app);
    const { visitor: member } = await invited({ role: "member" });
    await joinBy(member);
    expect(await stateOf(member)).toMatchObject({ status: "signed-in", user: { role: "member" } });
    expect([await rowsIn("cv"), await rowsIn("application")]).toEqual([0, 0]);
  });

  test(`demo data that fails doesn't stop a sign-up by ${way}, and can be loaded later`, async () => {
    const { visitor, usesOf } = await invited();
    const lines = captureConsole();
    await app.DB.exec(
      "CREATE TRIGGER broken BEFORE INSERT ON application BEGIN SELECT RAISE(ABORT, 'broken'); END",
    );
    const answer = await joinBy(visitor);
    if (way === "password") expect(answer.status).toBe(200);
    else expect(answer.location).toBe("/in");
    const state = await stateOf(visitor);
    if (state.status !== "signed-in") throw new Error("Not signed in");
    expect(await usesOf()).toBe(1);
    expect(await rowsIn("cv")).toBe(0);
    expect(lines.length, "the failure is logged").not.toBe(0);
    expect(lines.join("\n"), "without saying who").not.toContain("new@example.com");

    await app.DB.exec("DROP TRIGGER broken");
    expect(await app.core.as(state.actor).sandbox.load({ lang: "en" })).toMatchObject({ ok: true });
    expect([await rowsIn("cv"), await rowsIn("application")]).toEqual([2, 5]);
  });

  test(`demo data that never arrives doesn't hold up a sign-up by ${way}`, async () => {
    const { visitor } = await invited();
    const lines = captureConsole();
    const seed = vi.spyOn(app.visitor, "seedSandbox").mockReturnValue(new Promise(() => undefined));
    try {
      await joinBy(visitor);
      expect(seed).toHaveBeenCalledOnce();
    } finally {
      seed.mockRestore();
    }
    expect(await stateOf(visitor)).toMatchObject({ status: "signed-in", user: { role: "user" } });
    expect(lines.join("\n")).toContain("took too long");
  });
}

test("a weak password or a taken email costs no use, and the visitor can try again", async () => {
  await addUser(app, passwordHash, "known@example.com");
  const { visitor, usesOf } = await invited();
  expect((await signUp(visitor, "new@example.com", { password: "short" })).status).toBe(400);
  expect((await signUp(visitor, "known@example.com")).status).toBe(422);
  expect(await usesOf()).toBe(0);
  expect((await signUp(visitor, "new@example.com")).status).toBe(200);
});

test("our own pages can ask whether a visitor has a ticket, and browsers can't", async () => {
  const { visitor } = await invited();
  const ask = (headers: Headers) => app.auth.api.hasInviteTicket({ headers });
  expect(await ask(visitor.headers())).toEqual({ isValid: true });
  expect(await ask(browser(app).headers())).toEqual({ isValid: false });
  expect((await visitor.get("/invite/ticket")).status).toBe(404);
});

test("a ticket works for one account", async () => {
  const { visitor } = await invited({ maxUses: 5 });
  await signUp(visitor, "first@example.com");
  expect((await signUp(visitor, "second@example.com")).status).toBe(403);
});

test("a ticket that someone made up opens nothing", async () => {
  const { visitor, id } = await invited();
  const forged = new Headers(visitor.headers());
  const cookie = (forged.get("cookie") ?? "").replace(/(invite_ticket=)[^;]*/, `$1${id}.x`);
  expect(cookie).toContain(`invite_ticket=${id}.x`);
  forged.set("cookie", cookie);
  await expect(
    app.auth.api.signUpEmail({
      headers: forged,
      body: { name: "", email: "new@example.com", password: PASSWORD },
    }),
  ).rejects.toMatchObject({ statusCode: 403 });
});

test("an invite for one address takes only that one, by either way", async () => {
  const { visitor } = await invited({ email: "ada@example.com" });
  const refused = await signUp(visitor, "eve@example.com");
  expect(refused.status).toBe(400);
  expect(JSON.parse(refused.text)).toMatchObject({ code: "INVITE_EMAIL_MISMATCH" });
  expect((await signInWithGitHub(visitor, "eve@example.com")).location).toMatch(
    /^\/refused\?error=INVITE_EMAIL_MISMATCH&/,
  );
  expect((await signInWithGitHub(visitor, "ada@example.com")).location).toBe("/in");
});

test("no sign-up makes an owner, whatever it asks for", async () => {
  const { visitor } = await invited();
  await signUp(visitor, "new@example.com", { role: "admin" });
  await signUp(visitor, "new@example.com", { data: { role: "admin" } });
  expect((await people()).filter(({ role }) => role !== "user")).toEqual([]);
  const owners = await app.DB.prepare("SELECT count(*) AS n FROM user WHERE role = 'admin'");
  expect(await owners.first("n"), "only the one who invited them").toBe(1);
});

test("the code reaches no log and no address", async () => {
  const lines = captureConsole();
  const { code, visitor, checked } = await invited();
  await app.DB.exec("ALTER TABLE invite RENAME TO gone");
  try {
    expect((await enterCode(visitor, code)).status).toBe(500);
  } finally {
    await app.DB.exec("ALTER TABLE gone RENAME TO invite");
  }
  expect(lines.length, "the failure is logged").not.toBe(0);
  const seen = [...lines, checked.text, checked.location ?? "", visitor.headers().get("cookie")];
  for (const form of [code, code.replaceAll("-", "")]) expect(seen.join("\n")).not.toContain(form);
});
