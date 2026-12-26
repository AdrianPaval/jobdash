import { hashPassword } from "better-auth/crypto";
import { fail, ok } from "@jobdash/core";
import { redirect } from "next/navigation";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { browser, startAuth, type Browser, type TestAuth } from "./auth/testing/test-auth";
import {
  addUser,
  captureConsole,
  clearDatabase,
  enrol,
  PASSWORD,
  signIn,
} from "./auth/testing/users";
import { defineAction } from "./define-action";

// The two things Next and OpenNext give a request. Everything behind them is real.
const request = vi.hoisted(() => ({ env: {}, headers: new Headers() }));
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: () => ({ env: request.env }) }));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));

const GUEST = "guest@example.com";
const OWNER = "owner@example.com";
const NOT_FOUND = { ok: false, message: "errors.not_found" };
const MINUTE = 60_000;

let app: TestAuth;
let hash: string;
beforeAll(async () => {
  [app, hash] = await Promise.all([startAuth(), hashPassword(PASSWORD)]);
  request.env = app.env;
});
afterAll(() => app.stop());
beforeEach(async () => {
  await clearDatabase(app);
  sendAs(browser(app));
});

/** The next calls come from this browser. */
function sendAs(visitor: Browser) {
  request.headers = visitor.headers();
}

async function signInAsGuest() {
  await addUser(app, hash, GUEST);
  const guest = browser(app);
  await signIn(guest, GUEST);
  sendAs(guest);
}

async function signInAsOwner() {
  await addUser(app, hash, OWNER, "admin");
  const owner = browser(app);
  await enrol(owner, OWNER);
  sendAs(owner);
}

const signedInAgo = (ms: number) =>
  app.DB.prepare("UPDATE session SET created_at = ?")
    .bind(Date.now() - ms)
    .run();

const input = z.object({ name: z.string().trim().min(1) });
const greet = defineAction({ capability: "cv:manage", input }, (_core, { name }) =>
  Promise.resolve(ok(`Hello ${name}`)),
);
const invite = defineAction({ capability: "invite:create", input }, () =>
  Promise.resolve(ok("invited")),
);
const purge = defineAction({ capability: "source:manage", input, fresh: true }, () =>
  Promise.resolve(ok("purged")),
);

test("runs the handler with the checked input for a signed-in user who may", async () => {
  await signInAsGuest();
  expect(await greet({ name: "  Ada " })).toEqual({ ok: true, value: "Hello Ada" });
});

test("answers not found without a session", async () => {
  expect(await greet({ name: "Ada" })).toEqual(NOT_FOUND);
});

test("answers not found to a banned user whose session still exists", async () => {
  await signInAsGuest();
  await app.DB.exec("UPDATE user SET banned = 1");
  expect(await greet({ name: "Ada" })).toEqual(NOT_FOUND);
});

test("answers not found to the owner before the code", async () => {
  await addUser(app, hash, OWNER, "admin");
  const owner = browser(app);
  await signIn(owner, OWNER);
  sendAs(owner);
  expect(await invite({ name: "Ada" })).toEqual(NOT_FOUND);
});

test("answers not found without the capability, whatever else is wrong", async () => {
  await signInAsGuest();
  await signedInAgo(16 * MINUTE);
  expect(await invite({ name: "Ada" })).toEqual(NOT_FOUND);
  expect(await purge({ name: "" })).toEqual(NOT_FOUND);
});

test("asks for a new sign-in after 15 minutes, only where the action needs a fresh one", async () => {
  await signInAsOwner();
  await signedInAgo(14 * MINUTE);
  expect(await purge({ name: "x" })).toEqual({ ok: true, value: "purged" });
  await signedInAgo(16 * MINUTE);
  expect(await purge({ name: "x" })).toEqual({ ok: false, message: "errors.sign_in_again" });
  expect(await invite({ name: "x" })).toEqual({ ok: true, value: "invited" });
});

test("refuses input that doesn't match, however it was sent", async () => {
  await signInAsGuest();
  for (const bad of [{ name: "  " }, {}, null, new FormData()])
    expect(await greet(bad as never)).toEqual({ ok: false, message: "errors.invalid_input" });
});

test("turns an expected failure into its message", async () => {
  await signInAsGuest();
  const refuse = defineAction({ capability: "cv:manage", input }, () =>
    Promise.resolve(fail("not_found")),
  );
  expect(await refuse({ name: "Ada" })).toEqual(NOT_FOUND);
});

test("a crash answers with a general message and logs no values", async () => {
  await signInAsGuest();
  const lines = captureConsole();
  const crash = defineAction({ capability: "cv:manage", input }, () =>
    Promise.reject(new Error("Failed query: select 1\nparams: private@example.com")),
  );
  const answer = await crash({ name: "Ada" });
  expect(answer).toEqual({ ok: false, message: "errors.unexpected" });
  expect(lines.join("\n")).toMatch(/Failed query: select 1/);
  expect(lines.join("\n")).not.toMatch(/private@example\.com/);
});

test("lets Next's own redirect through", async () => {
  await signInAsGuest();
  const leave = defineAction({ capability: "cv:manage", input }, () => redirect("/jobs"));
  await expect(leave({ name: "Ada" })).rejects.toMatchObject({
    digest: expect.stringContaining("NEXT_REDIRECT") as string,
  });
});
