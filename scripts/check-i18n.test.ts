import { expect, test } from "vitest";
import { makeFolder, runScript } from "./testing/run-script";

const check = (en: object, it: object) =>
  runScript("check-i18n.ts", [
    makeFolder({ "en.json": JSON.stringify(en), "it.json": JSON.stringify(it) }),
  ]);

test("passes when both languages have the same keys, in any order", async () => {
  const { code, output } = await check(
    { jobs: { title: "Jobs", empty: "None" } },
    { jobs: { empty: "Nessuno", title: "Annunci" } },
  );
  expect(code, output).toBe(0);
});

test.each([
  [
    "Italian",
    { jobs: { title: "Jobs", empty: "None" } },
    { jobs: { title: "Annunci" } },
    "it.json",
  ],
  [
    "English",
    { jobs: { title: "Jobs" } },
    { jobs: { title: "Annunci", empty: "Nessuno" } },
    "en.json",
  ],
])("fails and names the key when %s lacks one", async (_language, en, it, file) => {
  const { code, output } = await check(en, it);
  expect(code).toBe(1);
  expect(output).toContain(`${file}: jobs.empty is missing`);
});

test("fails when a text is empty", async () => {
  const { code, output } = await check({ title: "Jobs" }, { title: " " });
  expect(code).toBe(1);
  expect(output).toContain("it.json: title is empty");
});

test("the app's own messages pass", async () => {
  const { code, output } = await runScript("check-i18n.ts", []);
  expect(code, output).toBe(0);
});
