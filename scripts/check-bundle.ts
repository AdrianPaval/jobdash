/**
 * Fails when a build holds a test-only route: `pnpm check:bundle`. They exist only
 * in a build made with `E2E=1`, so CI also runs this on that build and expects it to fail.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

/** The routes' addresses, and a text that their code carries wherever a bundler moves it. */
const TRACES = ["api/test/sign-in", "api/test/ai", "jobdash-test-only"];

const folder = process.argv[2] ?? "apps/web/.open-next";
if (!existsSync(join(folder, "worker.js"))) {
  console.error("There is no worker.js, so no bundle to check. Build it first.");
  process.exit(1);
}

const files = readdirSync(folder, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name));
const found = files.filter((file) => {
  const path = relative(folder, file).replaceAll("\\", "/");
  const content = readFileSync(file, "utf8");
  return TRACES.some((trace) => path.includes(trace) || content.includes(trace));
});

if (found.length > 0) {
  console.error("Test-only code in this build:");
  for (const file of found) console.error(`  ${relative(folder, file).replaceAll("\\", "/")}`);
  process.exitCode = 1;
} else console.log(`No test-only code in ${files.length} files`);
