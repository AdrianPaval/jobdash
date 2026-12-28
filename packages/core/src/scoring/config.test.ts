import { expect, test } from "vitest";
import { skillTotals, weightOf } from "./config";

// ADR 0020, "Skill weight": importance weight × category factor.
test.each([
  ["required", "programming_language", 2],
  ["preferred", "framework_library", 1],
  ["unspecified", "cloud_platform", 1],
  ["unspecified", "database", 1],
  ["unspecified", "tool", 1],
  ["unspecified", "practice", 1],
  ["required", "domain_knowledge", 1],
  ["unspecified", "domain_knowledge", 0.5],
  ["unspecified", "spoken_language", 0.5],
  ["required", "soft_skill", 0.5],
  ["unspecified", "soft_skill", 0.25],
] as const)("a %s %s weighs %d", (importance, category, weight) => {
  expect(weightOf(importance, category)).toBe(weight);
});

test("ADR 0020's worked example: six skills found by the dictionary weigh 4.75", () => {
  const weights = [
    weightOf("unspecified", "programming_language"), // TypeScript
    weightOf("unspecified", "framework_library"), // React
    weightOf("unspecified", "database"), // PostgreSQL
    weightOf("unspecified", "practice"), // Agile
    weightOf("unspecified", "spoken_language"), // English
    weightOf("unspecified", "soft_skill"), // teamwork
  ];
  expect(skillTotals(weights)).toEqual({ skillCount: 6, skillWeightTotal: 4.75 });
});
