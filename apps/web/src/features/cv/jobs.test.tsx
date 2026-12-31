import { expect, test, vi } from "vitest";
import {
  moveJob,
  newJob,
  printDates,
  readDates,
  sortByDate,
  toJob,
  thisMonth,
  toSaved,
  type Job,
} from "./jobs";

const TODAY = "2026-12";
const read = (startText: string, endText: string | null) =>
  readDates({ startText, endText: endText ?? "", isOngoing: endText === null }, TODAY);

test.each([
  ["2022-03", null, { start: "2022-03", end: null }],
  ["2022", "2023", { start: "2022", end: "2023" }],
  [" 03/2022 ", "2022-4", { start: "2022-03", end: "2022-04" }],
  ["2022-03", "2022", { start: "2022-03", end: "2022" }],
  ["", null, { start: null, end: null }],
  ["2026-12", null, { start: "2026-12", end: null }],
])("%j to %j can be saved", (start, end, dates) => {
  expect(read(start, end)).toEqual({ dates });
});

// ADR 0026: an end isn't before its start, and a start isn't in the future.
test.each([
  ["202", null, "start"],
  ["2022-13", null, "start"],
  ["March 2022", null, "start"],
  ["2027-01", null, "startFuture"],
  ["2027", null, "startFuture"],
  ["2022-03", "", "endMissing"],
  ["2022-03", "soon", "end"],
  ["2022-03", "2022-02", "endBefore"],
  ["2022-03", "2021", "endBefore"],
])("%j to %j can't: %s", (start, end, problem) => {
  expect(read(start, end)).toEqual({ problem });
});

test("a month begins at the user's own midnight", () => {
  vi.useFakeTimers({ now: new Date(2027, 0, 1, 0, 30) });
  expect(thisMonth()).toBe("2027-01");
  vi.useRealTimers();
});

test("dates print in the CV's language", () => {
  expect(printDates({ start: "2022-03", end: null }, "en", "present")).toBe("Mar 2022 – present");
  expect(printDates({ start: "2022-03", end: "2023" }, "it", "in corso")).toBe("mar 2022 – 2023");
  expect(printDates({ start: null, end: null }, "en", "present")).toBe("");
});

const job = (id: string, start: string | null, end: string | null): Job => ({
  ...newJob(),
  id,
  dates: { start, end },
});
const ids = (jobs: Job[]) => jobs.map(({ id }) => id).join("");

test("sorting puts what goes on first, then the newest, and what has no date last", () => {
  const jobs = [
    job("a", "2018", "2020"),
    job("b", null, null),
    job("c", "2021-04", null),
    job("d", "2019", "2020-06"),
    job("e", "2023", null),
  ];
  expect(ids(sortByDate(jobs))).toBe("ecdab");
});

test("a job moves by one place, and not past the ends", () => {
  const jobs = [job("a", null, null), job("b", null, null), job("c", null, null)];
  expect(ids(moveJob(jobs, "a", 1))).toBe("bac");
  expect(ids(moveJob(jobs, "c", -1))).toBe("acb");
  expect(moveJob(jobs, "a", -1)).toBe(jobs);
  expect(moveJob(jobs, "c", 1)).toBe(jobs);
});

test("a job is saved as it was read, without the lines that are still empty", () => {
  const saved = {
    id: "job-01",
    role: "Developer",
    organisation: "Fiordo (demo)",
    location: "",
    start: "2021",
    end: null,
    description: "",
    highlights: ["One", "Two"],
  };
  const read = toJob(saved);
  expect(toSaved(read)).toEqual(saved);
  const highlights = [...read.highlights, { key: "new", text: "  " }];
  expect(toSaved({ ...read, highlights })).toEqual(saved);
});
