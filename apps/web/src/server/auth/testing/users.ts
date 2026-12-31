import type { NewInvite } from "@jobdash/core/schemas";
import { makeOwner } from "@jobdash/core/testing";
import { inspect } from "node:util";
import { expect, onTestFinished, vi } from "vitest";
import { network } from "../../../../../../testing/no-internet";
import { PASSWORD, totp } from "./accounts";
import { fakeGitHub } from "./fake-github";
import type { Browser, TestAuth } from "./test-auth";

export { addUser, PASSWORD, totp } from "./accounts";

export const clearDatabase = ({ DB }: TestAuth) =>
  DB.exec(
    "DELETE FROM user; DELETE FROM verification; DELETE FROM rate_limit; DELETE FROM invite_check;",
  );

export const signIn = (visitor: Browser, email: string, password = PASSWORD) =>
  visitor.post("/sign-in/email", { email, password });

/** The owner's side: their pages, and a new invite. */
export async function ownerPages({ core, deps }: TestAuth) {
  const { admin } = core.as(await makeOwner(deps));
  const invite = async (values: Partial<NewInvite> = {}) => {
    const made = await admin.invites.create({
      ...{ role: "user", lang: "en", days: 7, maxUses: 1 },
      ...values,
    });
    if (!made.ok) throw new Error("No invite");
    return made.value;
  };
  return { ...admin, invite };
}

export const enterCode = (visitor: Browser, code: string) =>
  visitor.post("/invite/check", { code });

export const signUp = (visitor: Browser, email: string, more: object = {}) =>
  visitor.post("/sign-up/email", { name: "", email, password: PASSWORD, ...more });

/** Goes to GitHub and back, and returns where the browser lands. */
async function visitGitHub(visitor: Browser, email: string, path: string, body: object) {
  network.use(...fakeGitHub(email));
  try {
    const start = await visitor.post(path, { provider: "github", ...body });
    const { url } = JSON.parse(start.text) as { url: string };
    const state = new URL(url).searchParams.get("state") ?? "";
    return await visitor.get(`/callback/github?code=test&state=${encodeURIComponent(state)}`);
  } finally {
    network.resetHandlers();
  }
}

export const signInWithGitHub = (visitor: Browser, email: string) =>
  visitGitHub(visitor, email, "/sign-in/social", {
    ...{ callbackURL: "/in", errorCallbackURL: "/refused", requestSignUp: true },
  });

/** As the Account page does it. */
export const linkGitHub = (visitor: Browser, email: string) =>
  visitGitHub(visitor, email, "/link-social", {
    ...{ callbackURL: "/account", errorCallbackURL: "/account" },
  });

/** Signs in with the password and sets up 2FA. */
export async function enrol(visitor: Browser, email: string) {
  await signIn(visitor, email);
  const { text } = await visitor.post("/two-factor/enable", { password: PASSWORD });
  const { totpURI, backupCodes } = JSON.parse(text) as { totpURI: string; backupCodes: string[] };
  expect((await visitor.post("/two-factor/verify-totp", { code: totp(totpURI) })).status).toBe(200);
  return { totpURI, backupCodes };
}

/** Collects everything the code prints, until the test ends. */
export function captureConsole() {
  const lines: string[] = [];
  for (const method of ["log", "info", "warn", "error"] as const)
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      lines.push(inspect(args, { depth: 9 }));
    });
  onTestFinished(() => {
    vi.restoreAllMocks();
  });
  return lines;
}
