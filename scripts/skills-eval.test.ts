import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { makeFolder, runScript } from "./testing/run-script";

const posting = (skills: string[], ...text: string[]) => ({
  id: "one",
  title: "Developer",
  text,
  skills,
});
/** The dictionary finds React and TypeScript here, and the labels say React and Docker. */
const HALF_RIGHT = posting(["react", "docker"], "You know React.", "And TypeScript.");
const RIGHT = posting(["react"], "Conosci React.");

const evaluate = (files: Record<string, unknown>, ...flags: string[]) => {
  const folder = makeFolder(
    Object.fromEntries(Object.entries(files).map(([name, value]) => [name, JSON.stringify(value)])),
  );
  return { folder, run: runScript("skills-eval.ts", [folder, ...flags]) };
};
const same = (score: number) => ({ precision: score, recall: score });

test("reports precision and recall, overall and for each language", async () => {
  const { run } = evaluate({
    "en.json": [HALF_RIGHT],
    "it.json": [RIGHT],
    // Of 3 skills found 2 are right, and of 3 labels 2 are found.
    "baseline.json": { all: same(66.7), en: same(50), it: same(100) },
  });
  const { code, output } = await run;
  expect(code, output).toBe(0);
  expect(output).toMatch(/all\s+66\.7\s+66\.7/);
  expect(output).toMatch(/en\s+50\.0\s+50\.0/);
  expect(output).toMatch(/it\s+100\.0\s+100\.0/);
  expect(output).toContain("one: missed docker, wrong typescript");
});

test("passes 2 points below the baseline and fails further down", async () => {
  const withBaseline = (en: number) =>
    evaluate({
      "en.json": [HALF_RIGHT],
      "it.json": [RIGHT],
      "baseline.json": { all: same(66.7), en: same(en), it: same(100) },
    }).run;
  const [near, far] = await Promise.all([withBaseline(52), withBaseline(52.1)]);
  expect(near.code, near.output).toBe(0);
  expect(far.code, far.output).toBe(1);
  expect(far.output).toContain("en precision fell from 52.1 to 50.0");
});

test("fails without a baseline, and writes one when asked", async () => {
  const files = { "en.json": [HALF_RIGHT], "it.json": [RIGHT] };
  const without = await evaluate(files).run;
  expect(without.code, without.output).toBe(1);
  expect(without.output).toContain("There is no baseline.json");

  const { folder, run } = evaluate(files, "--write-baseline");
  expect((await run).code).toBe(0);
  expect(JSON.parse(readFileSync(join(folder, "baseline.json"), "utf8"))).toEqual({
    all: same(66.7),
    en: same(50),
    it: same(100),
  });
});

test("refuses a label that is no skill of the lists", async () => {
  const { code, output } = await evaluate({
    "en.json": [posting(["reactt"], "React")],
    "it.json": [RIGHT],
  }).run;
  expect(code).toBe(1);
  expect(output).toContain('one: "reactt" is no skill');
});
