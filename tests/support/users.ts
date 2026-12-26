import assert from "node:assert/strict";
import { inspect } from "node:util";
import type { TestContext } from "node:test";
import { fakeGitHub } from "./fake-github.ts";
import type { Browser, TestAuth } from "./test-auth.ts";
import { totp } from "./totp.ts";

export const PASSWORD = "correct-horse-battery";

export const clearDatabase = ({ DB }: TestAuth) =>
  DB.exec("DELETE FROM user; DELETE FROM verification; DELETE FROM rate_limit;");

/** A user with a password, written straight to the database because nobody can sign up. */
export async function addUser(
  { DB }: TestAuth,
  passwordHash: string,
  email: string,
  role: "admin" | "member" | "user" = "user",
) {
  const id = `id-of-${email}`;
  const now = Date.now();
  await DB.batch([
    DB.prepare(
      "INSERT INTO user (id, name, email, role, created_at, updated_at) VALUES (?1, 'Test', ?2, ?3, ?4, ?4)",
    ).bind(id, email, role, now),
    DB.prepare(
      "INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at) VALUES (?1, ?2, 'credential', ?2, ?3, ?4, ?4)",
    ).bind(`account-${id}`, id, passwordHash, now),
  ]);
  return id;
}

export const signIn = (visitor: Browser, email: string, password = PASSWORD) =>
  visitor.post("/sign-in/email", { email, password });

/** Goes to GitHub and back, and returns where the browser lands. */
export async function signInWithGitHub(visitor: Browser, email: string) {
  const restore = fakeGitHub(email);
  try {
    const start = await visitor.post("/sign-in/social", {
      provider: "github",
      callbackURL: "/in",
      errorCallbackURL: "/refused",
      requestSignUp: true,
    });
    const { url } = JSON.parse(start.text) as { url: string };
    const state = new URL(url).searchParams.get("state") ?? "";
    return await visitor.get(`/callback/github?code=test&state=${encodeURIComponent(state)}`);
  } finally {
    restore();
  }
}

/** Signs in with the password and sets up 2FA. */
export async function enrol(visitor: Browser, email: string) {
  await signIn(visitor, email);
  const { text } = await visitor.post("/two-factor/enable", { password: PASSWORD });
  const { totpURI, backupCodes } = JSON.parse(text) as { totpURI: string; backupCodes: string[] };
  assert.equal(
    (await visitor.post("/two-factor/verify-totp", { code: totp(totpURI) })).status,
    200,
  );
  return { totpURI, backupCodes };
}

/** Collects everything the code prints, until the test ends. */
export function captureConsole(t: TestContext) {
  const lines: string[] = [];
  for (const method of ["log", "info", "warn", "error"] as const)
    t.mock.method(console, method, (...args: unknown[]) => lines.push(inspect(args, { depth: 9 })));
  return lines;
}
