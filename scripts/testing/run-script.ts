import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { onTestFinished } from "vitest";

/** Runs one of the repo's scripts as a real command. */
export function runScript(
  script: string,
  args: string[],
  options: { env?: object; input?: string } = {},
) {
  return new Promise<{ code: number | null; output: string }>((done) => {
    const child = spawn(process.execPath, [`scripts/${script}`, ...args], {
      env: { ...process.env, ...options.env },
    });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("close", (code) => {
      done({ code, output });
    });
    child.stdin.end(options.input);
  });
}

/** A folder with these files, deleted after the test. */
export function makeFolder(files: Record<string, string>) {
  const folder = mkdtempSync(join(tmpdir(), "jobdash-test-"));
  onTestFinished(() => {
    rmSync(folder, { recursive: true, force: true });
  });
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), content);
  }
  return folder;
}
