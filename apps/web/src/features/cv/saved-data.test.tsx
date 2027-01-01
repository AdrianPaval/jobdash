import type { CvDamage } from "@jobdash/core";
import { expect, test } from "vitest";
import { readSaved, toPlainText } from "./saved-data";

const names = {
  label: (key: string) => key.toUpperCase(),
  skill: (id: number) => (id === 3 ? "React" : String(id)),
  yes: "Yes",
  no: "No",
};
const damage: CvDamage = { path: ["experience", 0, "start"], reason: "date" };
const read = (data: unknown, where = damage) => readSaved(JSON.stringify(data), where, names);

test("all that is saved shows, whatever its shape, and what doesn't fit is marked", () => {
  const groups = read({
    basics: {
      fullName: "Alex",
      location: { city: "Genova" },
      links: [{ id: "x", url: "a.example" }],
    },
    summary: null,
    experience: [
      { id: "job-01", role: "Dev", start: "spring", highlights: ["One", "Two"], skillIds: [3, 99] },
      "a job that is only text",
    ],
    projects: [],
    privacyConsent: true,
    newer: { deep: [[1, 2]] },
  });
  expect(groups.map(({ title, rows }) => [title, ...rows.map((row) => row.text)])).toEqual([
    ["BASICS", "Alex", "Genova", "a.example"],
    [null, ""],
    ["EXPERIENCE 1", "Dev", "spring", "One\nTwo", "React\n99"],
    ["EXPERIENCE 2", "a job that is only text"],
    [null, "Yes"],
    ["NEWER", "1\n2"],
  ]);
  expect(groups.flatMap(({ rows }) => rows.filter((row) => row.isDamaged))).toEqual([
    { label: "START", text: "spring", isDamaged: true },
  ]);
  expect(toPlainText(groups)).toContain("EXPERIENCE 1\nROLE: Dev\nSTART: spring");
  expect(toPlainText(groups), "empty fields aren't copied").not.toContain("SUMMARY");
});

test("what doesn't fit inside a list marks the whole list", () => {
  const where = { ...damage, path: ["experience", 0, "highlights", 1] };
  const [group] = read({ experience: [{ role: "Dev", highlights: ["One", "x"] }] }, where);
  expect(group?.rows.map(({ isDamaged }) => isDamaged)).toEqual([false, true]);
});

test("text that isn't JSON shows as it is", () => {
  const groups = readSaved("{oops", { path: [], reason: "notJson" }, names);
  expect(toPlainText(groups)).toBe("{oops");
});
