import { expect, test } from "vitest";
import { daysSince, daysUntil, findDayProblem, isQuiet, localDay, romeDay } from "./calendar";

test("a day is the one on the user's own calendar", () => {
  const lateInTheEvening = new Date(2027, 0, 2, 23, 59);
  expect(localDay(lateInTheEvening)).toBe("2027-01-02");
  expect(romeDay(new Date("2027-01-02T23:30:00Z"))).toBe("2027-01-03");
});

test.each([
  ["2027-01-02", "2027-01-02", 0],
  ["2026-12-31", "2027-01-02", 2],
  // Over the night when the clocks change.
  ["2027-03-27", "2027-03-29", 2],
  ["2027-01-03", "2027-01-02", 0],
])("from %s to %s it is %i days", (day, today, days) => {
  expect(daysSince(day, today)).toBe(days);
});

test("no reply counts from the 21st day, and that day starts at the user's own midnight", () => {
  const since = "2027-01-01";
  expect(isQuiet(since, localDay(new Date(2027, 0, 21, 23, 59)), 21)).toBe(false);
  expect(isQuiet(since, localDay(new Date(2027, 0, 22, 0, 0)), 21)).toBe(true);
});

test("a next step is late from the midnight after its day", () => {
  const day = "2027-01-02";
  expect(daysUntil(day, localDay(new Date(2027, 0, 1, 12)))).toBe(1);
  expect(daysUntil(day, localDay(new Date(2027, 0, 2, 23, 59)))).toBe(0);
  expect(daysUntil(day, localDay(new Date(2027, 0, 3, 0, 0)))).toBe(-1);
});

const TODAY = "2027-01-10";
const BEFORE = ["2027-01-01", "2027-01-05", "2027-01-08"];
test.each([
  ["nothing wrong", BEFORE, null],
  ["the same day twice", ["2027-01-05", "2027-01-05", "2027-01-08"], null],
  ["none", ["2027-01-01", "", "2027-01-08"], { index: 1, is: "noDay" }],
  ["the future", ["2027-01-01", "2027-01-05", "2027-01-11"], { index: 2, is: "futureDay" }],
  [
    "before the previous one",
    ["2027-01-01", "2026-12-31", "2027-01-08"],
    { index: 1, is: "beforePrevious", than: "2027-01-01" },
  ],
  [
    "after the next one: the day that was changed is to blame",
    ["2027-01-01", "2027-01-09", "2027-01-08"],
    { index: 1, is: "afterNext", than: "2027-01-08" },
  ],
])("the days of a history: %s", (_, days, problem) => {
  expect(findDayProblem(days, BEFORE, TODAY)).toEqual(problem);
});

test("a day that was noted further east may still be tomorrow here", () => {
  expect(findDayProblem(["2027-01-11"], ["2027-01-11"], TODAY)).toBeNull();
});
