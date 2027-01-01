import type { CvSkill } from "@jobdash/core";
import { expect, test } from "vitest";
import en from "../../../messages/en.json";
import { printSkills, printTags } from "./print-skills";

let lastId = 0;
const skill = (
  label: string,
  category: CvSkill["category"],
  years: number | null = null,
  level: CvSkill["level"] = null,
): CvSkill => ({
  ...{ skillId: ++lastId, label: { en: label, it: label }, category, years, level },
  ...{ isLanguage: category === "spoken_language", isRetired: false },
});
const REACT = skill("React", "framework_library", 2);
const CSS = skill("CSS", "programming_language", 9);
const SQL = skill("SQL", "programming_language");
const D1 = skill("D1", "database", 2);
const AWS = skill("AWS", "cloud_platform");
const SCRUM = skill("Scrum", "practice", 0);
const ENGLISH = skill("English", "spoken_language", null, "C1");
const ITALIAN = skill("Italian", "spoken_language", null, "native");
const ALL = [SCRUM, SQL, REACT, ITALIAN, CSS, D1, AWS, ENGLISH];

const asked = (...skills: CvSkill[]) =>
  new Map(
    skills.map(({ skillId }, index) => [skillId, { share: 0.5, rank: index + 1, isCounted: true }]),
  );
const options = { language: "en", words: en.cvs.printWords, asked: null, hasYears: false } as const;

test("skills print by demand, then years, then name", () => {
  expect(printSkills(ALL, { ...options, asked: asked(AWS, REACT) }).skills).toBe(
    "AWS · React · CSS · D1 · Scrum · SQL",
  );
});

test("without a market they print by years, then name", () => {
  expect(printSkills(ALL, options).skills).toBe("CSS · D1 · React · Scrum · AWS · SQL");
});

test("with years, a comma goes between the skills", () => {
  expect(printSkills([REACT, SCRUM, SQL], { ...options, hasYears: true }).skills).toBe(
    "React · 2 y, Scrum · under 1 y, SQL",
  );
});

test("the groups keep the order of demand, and an empty one is left out", () => {
  const { groups, languages } = printSkills(ALL, { ...options, asked: asked(AWS, SQL) });
  expect(groups).toEqual([
    { title: "Programming languages", skills: "SQL, CSS" },
    { title: "Frameworks and libraries", skills: "React" },
    { title: "Practices", skills: "Scrum" },
    { title: "Cloud and data", skills: "AWS, D1" },
  ]);
  expect(languages).toBe("English (C1) · Italian (native)");
});

test("an entry's skills print in the order they were tagged", () => {
  expect(printTags([SQL.skillId, 999, REACT.skillId], ALL, "en")).toBe("SQL, React");
  expect(printTags([], ALL, "en")).toBe("");
});
