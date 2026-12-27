import { http as msw, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { network, testHttp } from "../../testing/network";
import feed from "./fixtures/page-1.json";
import { remoteok } from "./index";

const FEED = "https://remoteok.com/api";
const [notice, first] = feed;

const answerWith = (body: unknown) => {
  network.use(msw.get(FEED, () => HttpResponse.json(body as object)));
};
/** What the feed makes of one item that differs from the first one in these fields. */
const read = async (fields: object) => {
  answerWith([notice, { ...first, position: "Software Engineer", ...fields }]);
  return remoteok.fetchPage(null, testHttp());
};

test("reads the whole feed in one request, without the notice at its start", async () => {
  answerWith(feed);
  const page = await remoteok.fetchPage(null, testHttp());
  expect(page).toMatchObject({ invalid: 0, next: null });
  expect(page.postings.length).toBeGreaterThan(0);
  expect(page.postings.length + page.skipped).toBe(feed.length - 1);
});

test("maps every field of an item", async () => {
  const { postings } = await read({
    id: "7",
    url: "https://remoteok.example/remote-jobs/7",
    apply_url: "https://remoteok.example/remote-jobs/7",
    position: " Boat Software Engineer ",
    company: "Fiordo",
    location: "US Only",
    description: "<p>Boats</p>",
    date: "2026-06-15T06:31:19+00:00",
    salary_min: 50_000,
    salary_max: 65_000,
  });
  expect(postings).toEqual([
    {
      sourceId: "7",
      title: "Boat Software Engineer",
      companyName: "Fiordo",
      category: "software",
      url: "https://remoteok.example/remote-jobs/7",
      applyUrl: "https://remoteok.example/remote-jobs/7",
      descriptionHtml: "<p>Boats</p>",
      hasFullDescription: true,
      workMode: "remote",
      eligibleCountries: ["US"],
      locationText: "US Only",
      city: null,
      country: null,
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      salaryPeriod: null,
      salaryText: "50000–65000",
      postedAt: new Date("2026-06-15T06:31:19Z"),
      expiresAt: null,
    },
  ]);
});

test.each([
  ["Software Engineer, Marketing Tools", "software"],
  ["Senior Backend Engineer - Payroll", "software"],
  ["Senior Site Reliability Engineer", "devops"],
  ["Machine Learning Engineer II", "data"],
  ["Data Analyst", "data"],
  ["Application Security Engineer", "security"],
  ["QA Engineer", "qa"],
  ["Director, Product Design", "design"],
  ["Product Owner", "product"],
  ["Product Engineer", "software"],
  ["Help Desk Technician", "it_support"],
  ["Marketing Manager", undefined],
  ["Head of Product Marketing", undefined],
  ["Senior Sales Engineer, Cloud Security", undefined],
  ["Mechanical Engineer, Paper Boats", undefined],
  ["Executive Assistant", undefined],
])("%s is %s by its title, whatever its tags say", async (position, category) => {
  const { postings, skipped, invalid } = await read({ position, tags: ["devops", "design"] });
  expect(postings[0]?.category).toBe(category);
  expect([skipped, invalid]).toEqual([category ? 0 : 1, 0]);
});

test.each([
  ["Worldwide", []],
  ["UK Only", ["GB"]],
  ["U.S.", ["US"]],
  ["", null],
  ["Atlantis", null],
])("reads the location '%s'", async (location, countries) => {
  const { postings } = await read({ location });
  expect(postings[0]?.eligibleCountries).toEqual(countries);
});

test("a description loses the word for applicants, whose tag is our address", async () => {
  const { postings } = await read({
    description:
      "<p>Boats</p>  Please mention the word **LANTERN** and tag RMTkyLjAuMi4x when applying to " +
      "show you read the job post completely (#RMTkyLjAuMi4x). This is a beta feature.",
  });
  expect(postings[0]?.descriptionHtml).toBe("<p>Boats</p>");
});

test("text that was encoded twice is repaired, and other text stays as it is", async () => {
  const { postings } = await read({
    company: "Caff\u00c3\u00a8 Fiordo",
    description: "It\u00e2\u0080\u0099s a b\u00e2teau, d\u00e9j\u00e0 vu \u2019",
  });
  expect(postings[0]).toMatchObject({
    companyName: "Caffè Fiordo",
    descriptionHtml: "It’s a bâteau, déjà vu ’",
  });
});

test("a salary of 0 is none", async () => {
  const { postings } = await read({ salary_min: 0, salary_max: 0 });
  expect(postings[0]?.salaryText).toBeNull();
});

test("a malformed item is counted and the others are kept", async () => {
  const good = { ...first, position: "Software Engineer" };
  const bad = [
    null,
    { ...good, position: "" },
    { ...good, date: "yesterday" },
    { ...good, url: "javascript:alert(1)" },
  ];
  answerWith([notice, good, ...bad]);
  const { postings, invalid } = await remoteok.fetchPage(null, testHttp());
  expect([postings.length, invalid]).toEqual([1, 4]);
});

test("an empty feed is a page without postings", async () => {
  answerWith([notice]);
  const none = { postings: [], invalid: 0, skipped: 0, next: null };
  expect(await remoteok.fetchPage(null, testHttp())).toEqual(none);
});

test("an answer that isn't the feed fails the page", async () => {
  answerWith({ error: "Busy" });
  await expect(remoteok.fetchPage(null, testHttp())).rejects.toThrow("unexpected_answer");
});
