import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { browser, startAuth, type TestAuth } from "./support/test-auth.ts";
import { signIn } from "./support/users.ts";

const EMAIL = "Owner@Example.com";
const PASSWORD = "a-long-enough-password";

const folder = mkdtempSync(join(tmpdir(), "jobdash-bootstrap-"));
let app: TestAuth;
before(async () => {
  app = await startAuth(folder);
});
after(async () => {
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
    assert.equal(code, 1, output);
  }
  assert.equal(await countUsers(), 0);

  const first = await bootstrap([EMAIL, PASSWORD]);
  assert.equal(first.code, 0, first.output);
  assert.doesNotMatch(first.output, /owner@example\.com|a-long-enough-password/i);
  const answer = await signIn(browser(app), "owner@example.com", PASSWORD);
  assert.equal(answer.status, 200);
  assert.equal(await app.DB.prepare("SELECT role FROM user").first("role"), "admin");

  const second = await bootstrap(["other@example.com", PASSWORD]);
  assert.equal(second.code, 1);
  assert.match(second.output, /already has an owner/);
  assert.equal(await countUsers(), 1);
});

for (const args of [[], ["--env", "staging"]]) {
  test(`refuses to guess the environment from "${args.join(" ")}"`, async () => {
    const { code, output } = await bootstrap([EMAIL, PASSWORD], args);
    assert.equal(code, 1);
    assert.match(output, /--env <local\|preview\|prod>/);
  });
}
