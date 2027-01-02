import { expect, test } from "vitest";
import { daysSince, localDay, romeDay } from "./calendar";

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
