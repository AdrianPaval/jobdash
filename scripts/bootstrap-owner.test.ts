import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { browser, startAuth, type TestAuth } from "../apps/web/src/server/auth/testing/test-auth";
import { signIn } from "../apps/web/src/server/auth/testing/users";

const EMAIL = "Owner@Example.com";
const PASSWORD = "a-long-enough-password";

const folder = mkdtempSync(join(tmpdir(), "jobdash-bootstrap-"));
let app: TestAuth;
beforeAll(async () => {
  app = await startAuth(folder);
});
afterAll(async () => {
  await app.stop();
  rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
});

/** Runs the real command, answering its questions through stdin. */
function bootstrap(answers: string[], args = ["--env", "local", "--persist-to", folder]) {
  return new Promise<{ code: number | null; output: string }>((done) => {
    const child = spawn(process.execPath, ["scripts/bootstrap-owner.ts", ...args]);
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("close", (code) => done({ code, output }));
    child.stdin.end(answers.join("\n") + "\n");
  });
}
const countUsers = () => app.DB.prepare("SELECT count(*) AS n FROM user").first<number>("n");

test("creates the one owner, who can sign in, and refuses a second", async () => {
  for (const refused of [
    [EMAIL, "short"],
    ["josé@example.com", PASSWORD], // sign-in would never accept it
  ]) {
    const { code, output } = await bootstrap(refused);
    expect(code, output).toBe(1);
  }
  expect(await countUsers()).toBe(0);

  const first = await bootstrap([EMAIL, PASSWORD]);
  expect(first.code, first.output).toBe(0);
  expect(first.output).not.toMatch(/owner@example\.com|a-long-enough-password/i);
  const answer = await signIn(browser(app), "owner@example.com", PASSWORD);
  expect(answer.status).toBe(200);
  expect(await app.DB.prepare("SELECT role FROM user").first("role")).toBe("admin");

  const second = await bootstrap(["other@example.com", PASSWORD]);
  expect(second.code).toBe(1);
  expect(second.output).toMatch(/already has an owner/);
  expect(await countUsers()).toBe(1);
});

for (const args of [[], ["--env", "staging"]]) {
  test(`refuses to guess the environment from "${args.join(" ")}"`, async () => {
    const { code, output } = await bootstrap([EMAIL, PASSWORD], args);
    expect(code).toBe(1);
    expect(output).toMatch(/--env <local\|preview\|prod>/);
  });
}
