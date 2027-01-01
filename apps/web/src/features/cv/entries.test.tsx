import { expect, test, vi } from "vitest";
import {
  isWaiting,
  moveEntry,
  newEntry,
  printDates,
  readDates,
  readEntries,
  readLinks,
  readUrl,
  settle,
  shortUrl,
  sortByDate,
  thisMonth,
  toSaved,
  toSavedLinks,
  type Entry,
} from "./entries";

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
  expect(printDates("experience", { start: "2022-03", end: null }, "en", "present")).toBe(
    "Mar 2022 – present",
  );
  expect(printDates("experience", { start: "2022-03", end: "2023" }, "it", "in corso")).toBe(
    "mar 2022 – 2023",
  );
  expect(printDates("experience", { start: null, end: null }, "en", "present")).toBe("");
  const issued = { start: "2019-05", end: null };
  expect(printDates("certifications", issued, "en", "present")).toBe("May 2019");
});

const job = (id: string, start: string | null, end: string | null): Entry => ({
  ...newEntry(),
  id,
  dates: { start, end },
});
const ids = (jobs: Entry[]) => jobs.map(({ id }) => id).join("");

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

test("an entry moves by one place, and not past the ends", () => {
  const jobs = [job("a", null, null), job("b", null, null), job("c", null, null)];
  expect(ids(moveEntry(jobs, "a", 1))).toBe("bac");
  expect(ids(moveEntry(jobs, "c", -1))).toBe("acb");
  expect(moveEntry(jobs, "a", -1)).toBe(jobs);
  expect(moveEntry(jobs, "c", 1)).toBe(jobs);
});

const DATES = { start: "2021", end: "2022-05" };
const URL = "https://tides.example";
test("an entry of each kind is saved as it was read, without the lines that are still empty", () => {
  const job = {
    ...{ id: "job-01", role: "Developer", organisation: "Fiordo (demo)", location: "Genova" },
    ...{ description: "", highlights: ["One", "Two"], skillIds: [3], ...DATES },
  };
  const project = {
    ...{ id: "project-01", name: "Tides", role: "Author", url: URL },
    ...{ description: "When to sail", highlights: ["One"], skillIds: [], ...DATES },
  };
  const school = {
    ...{ id: "school-01", qualification: "BSc", institution: "Fiordo", notes: "Boats", ...DATES },
  };
  const certification = {
    ...{ id: "cert-01", name: "Skipper", issuer: "Harbour", issued: "2019-05", url: null },
  };
  const jobs = readEntries("experience", [job]);
  expect(toSaved("experience", jobs)).toEqual([job]);
  expect(toSaved("projects", readEntries("projects", [project]))).toEqual([project]);
  expect(toSaved("education", readEntries("education", [school]))).toEqual([school]);
  expect(toSaved("certifications", readEntries("certifications", [certification]))).toEqual([
    certification,
  ]);
  const withEmptyLine = jobs.map((one) => ({
    ...one,
    highlights: [...one.highlights, { key: "new", text: "  " }],
  }));
  expect(toSaved("experience", withEmptyLine)).toEqual([job]);
});

test.each([
  ["", null],
  ["  ", null],
  ["https://a.example/me?x=1", "https://a.example/me?x=1"],
  [" http://a.example ", "http://a.example"],
  ["github.example/alex", "https://github.example/alex"],
  ["www.a.example", "https://www.a.example"],
])("%j is saved as the address %j", (typed, url) => {
  expect(readUrl(typed, 500)).toBe(url);
});

test.each([
  "github",
  "a.",
  "https://",
  "https://a",
  "my site.example",
  "javascript:alert(1)",
  "ftp://a.example",
  "mailto:alex@a.example",
  `https://a.example/${"x".repeat(500)}`,
])("%j is no web address", (typed) => {
  expect(readUrl(typed, 500)).toBeUndefined();
});

test("an address prints without what every address has", () => {
  expect(shortUrl("https://www.a.example/")).toBe("a.example");
  expect(shortUrl("http://a.example/me")).toBe("a.example/me");
});

test("half an address waits, and the last whole one stays", () => {
  const typed = settle({ ...newEntry(), urlText: "a.example" }, 500);
  expect(typed.url).toBe("https://a.example");
  const half = settle({ ...typed, urlText: "a" }, 500);
  expect([half.url, isWaiting(half, 500)]).toEqual(["https://a.example", true]);
  expect(settle({ ...half, urlText: "" }, 500).url).toBeNull();
});

test("a link that says nothing yet isn't saved", () => {
  const saved = [
    { id: "link-01", label: "Site", url: URL },
    { id: "link-02", label: null, url: URL },
  ];
  const links = readLinks(saved);
  const empty = { id: "link-03", label: " ", urlText: "a", url: null };
  expect(toSavedLinks([...links, empty])).toEqual([saved[0], { ...saved[1], label: "" }]);
});
