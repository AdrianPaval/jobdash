import { expect, test } from "vitest";
import { cvCompleteness } from "./completeness";
import { emptyCvContent, parseCvContent, type CvContent } from "./content";

const entry = {
  id: "exp-01",
  role: "Developer",
  organisation: "Fiordo",
  location: null,
  start: "2021-04",
  end: null,
  description: null,
  highlights: [],
  skillIds: [],
};
const stored = (changes: object) =>
  JSON.stringify({ ...emptyCvContent("en", "Frontend Developer"), ...changes });
const read = (changes: object) => parseCvContent(stored(changes), 1);

test("a new CV is complete enough to save, and only warns about what isn't filled in yet", () => {
  const content = emptyCvContent("it", "Sviluppatore Frontend");
  expect(parseCvContent(JSON.stringify(content), 1)).toEqual({ ok: true, content });
  expect(content).toEqual({
    basics: {
      fullName: null,
      headline: "Sviluppatore Frontend",
      email: null,
      phone: null,
      location: { city: null, country: null },
      links: [],
    },
    summary: null,
    experience: [],
    education: [],
    projects: [],
    certifications: [],
    privacyConsent: true,
  });
  expect(cvCompleteness(content)).toEqual(["basics.fullName", "basics.contact"]);
  expect(emptyCvContent("en", null).privacyConsent).toBe(false);
});

test("text is trimmed, and nothing but spaces is nothing", () => {
  const answer = read({ summary: "  Builds boats.\n ", certifications: [] });
  expect(answer).toMatchObject({ ok: true, content: { summary: "Builds boats." } });
  expect(read({ summary: "   " })).toMatchObject({ ok: true, content: { summary: null } });
  const { basics } = emptyCvContent("en", null);
  const email = (typed: string) => read({ basics: { ...basics, email: typed } });
  expect(email(" sam@example.com ")).toMatchObject({
    content: { basics: { email: "sam@example.com" } },
  });
  expect(email("")).toMatchObject({ content: { basics: { email: null } } });
  expect(email("sam")).toMatchObject({
    ok: false,
    issue: { path: ["basics", "email"], reason: "email" },
  });
});

// ADR 0026, "Hard limits".
test.each([
  ["a summary of 1,201 characters", { summary: "x".repeat(1201) }, ["summary"], "tooLong"],
  [
    "21 jobs",
    { experience: Array.from({ length: 21 }, (_, n) => ({ ...entry, id: `exp-${n + 10}` })) },
    ["experience"],
    "tooMany",
  ],
  [
    "a date that is no month",
    { experience: [{ ...entry, start: "04/2021" }] },
    ["experience", 0, "start"],
    "date",
  ],
  [
    "an end before its start",
    { experience: [{ ...entry, end: "2020" }] },
    ["experience", 0, "end"],
    "endBefore",
  ],
  [
    "nine highlights",
    { experience: [{ ...entry, highlights: Array(9).fill("Shipped") }] },
    ["experience", 0, "highlights"],
    "tooMany",
  ],
  ["a job that is gone", { experience: [null] }, ["experience", 0], "other"],
  ["no list of projects", { projects: undefined }, ["projects"], "missing"],
])("%s is refused, and what was saved is given back", (_, changes, path, reason) => {
  const raw: unknown = JSON.parse(stored(changes));
  const answer = read(changes);
  expect(answer).toMatchObject({ ok: false, raw, issue: { path, reason } });
});

test("an end in the same year as a start without a month is fine", () => {
  expect(read({ experience: [{ ...entry, start: "2021-04", end: "2021" }] }).ok).toBe(true);
});

test("a link that isn't a web address is refused", () => {
  const basics = { ...emptyCvContent("en", null).basics };
  const link = { id: "link-01", label: "Site", url: "javascript:alert(1)" };
  expect(read({ basics: { ...basics, links: [link] } }).ok).toBe(false);
  expect(read({ basics: { ...basics, links: [{ ...link, url: "https://a.example" }] } }).ok).toBe(
    true,
  );
});

test("over 64 KB in all is refused, though every field fits", () => {
  const long = {
    ...entry,
    description: "è".repeat(1500),
    highlights: Array(8).fill("è".repeat(300)),
  };
  const experience = Array.from({ length: 20 }, (_, n) => ({ ...long, id: `exp-${n + 10}` }));
  expect(read({ experience })).toMatchObject({
    ok: false,
    issue: { path: [], reason: "tooBig" },
  });
});

test("what isn't JSON, or is of a later version, is given back too", () => {
  expect(parseCvContent("{oops", 1)).toMatchObject({
    ok: false,
    raw: "{oops",
    issue: { reason: "notJson" },
  });
  expect(parseCvContent(stored({}), 2)).toMatchObject({ ok: false, issue: { reason: "version" } });
});

test("an entry warns about its missing essentials", () => {
  const content: CvContent = {
    ...emptyCvContent("en", null),
    experience: [{ ...entry, role: null, start: null }],
    projects: [{ ...entry, id: "pro-01", name: "  ", role: null, url: null, start: "2020" }],
    certifications: [{ id: "cer-01", name: null, issuer: null, issued: null, url: null }],
  };
  content.basics.fullName = "Alex Rossi";
  content.basics.phone = "+39 000";
  expect(cvCompleteness(content)).toEqual([
    "experience.exp-01.role",
    "experience.exp-01.start",
    "projects.pro-01.name",
    "certifications.cer-01.name",
  ]);
});
