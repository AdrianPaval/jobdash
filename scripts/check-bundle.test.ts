import { expect, test } from "vitest";
import { makeFolder, runScript } from "./testing/run-script";

const check = (files: Record<string, string>) => runScript("check-bundle.ts", [makeFolder(files)]);
const CLEAN = { "worker.js": "export default {}", "server/app/api/health/route.js": "ok" };

test("passes on a bundle without test code", async () => {
  const { code, output } = await check(CLEAN);
  expect(code, output).toBe(0);
});

test.each([
  ["the test route's folder", { "server/app/api/test/sign-in/route.js": "x" }],
  ["the route in a manifest", { "manifest.json": '{"/api/test/sign-in/route":"x"}' }],
  ["its code, wherever it ended up", { "chunks/1.js": 'throw Error("jobdash-test-only")' }],
])("fails on %s", async (_what, files) => {
  const { code, output } = await check({ ...CLEAN, ...files });
  expect(code).toBe(1);
  expect(output).toContain(Object.keys(files)[0]);
});

test("fails when there is no bundle to check", async () => {
  const { code, output } = await check({});
  expect(code).toBe(1);
  expect(output).toMatch(/no worker\.js/);
});
