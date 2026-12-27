import { http as msw, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { network, testHttp } from "../../testing/network";
import type { Company } from "../company";
import fixture from "./fixtures/fiordo.json";
import { greenhouse } from "./index";

const company: Company = {
  ats: "greenhouse",
  slug: "fiordo",
  name: "Fiordo",
  domain: "fiordo.example",
  addedAt: "2026-06-15",
};
const board = greenhouse(company);
const [first] = fixture.jobs;

const answerWith = (body: unknown) => {
  network.use(
    msw.get("https://boards-api.greenhouse.io/v1/boards/fiordo/jobs", ({ request }) =>
      new URL(request.url).searchParams.get("content") === "true"
        ? HttpResponse.json(body as object)
        : new HttpResponse(null, { status: 400 }),
    ),
  );
};
const read = async (fields: object) => {
  answerWith({ jobs: [{ ...first, ...fields }], meta: { total: 1 } });
  return board.fetchPage(null, testHttp());
};

test("keeps the jobs that are ours and open to Italy, in one request", async () => {
  answerWith(fixture);
  const { postings, ...rest } = await board.fetchPage(null, testHttp());
  expect(postings.map(({ title, workMode, country }) => [title, workMode, country])).toEqual([
    ["Pontoon Software Engineer", "unknown", "IT"],
    ["Lantern Security Engineer", "remote", "IT"],
  ]);
  expect(rest).toEqual({ invalid: 0, skipped: 3, next: null });
});

test("maps every field of a job, whose description is HTML that was escaped", async () => {
  const { postings } = await read({ content: "&lt;p&gt;Boats &amp;amp; tides&lt;/p&gt;" });
  expect(postings).toEqual([
    {
      sourceId: "930001",
      title: "Pontoon Software Engineer",
      companyName: "Fiordo",
      category: "software",
      url: "https://careers.fiordo.example/detail/930001/",
      applyUrl: "https://careers.fiordo.example/detail/930001/",
      descriptionHtml: "<p>Boats &amp; tides</p>",
      hasFullDescription: true,
      // Greenhouse has no field for it.
      workMode: "unknown",
      eligibleCountries: null,
      locationText: "Rome, Italy",
      city: "Rome",
      country: "IT",
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      salaryPeriod: null,
      salaryText: null,
      postedAt: new Date("2026-06-14T08:00:00Z"),
      expiresAt: null,
    },
  ]);
});

test.each<[string, object]>([
  ["Italy, Remote", { workMode: "remote", eligibleCountries: ["IT"], city: null, country: "IT" }],
  [
    "France, Remote; Italy, Remote ; The Netherlands, Remote",
    { workMode: "remote", eligibleCountries: ["FR", "IT", "NL"], country: "IT" },
  ],
  // Remote, but only from Germany. In Italy it is the office.
  [
    "Rome, Italy; Germany, Remote",
    { workMode: "unknown", eligibleCountries: null, city: "Rome", country: "IT" },
  ],
  [
    "Paris, France; EMEA, Remote",
    { workMode: "remote", city: null, country: null, locationText: "Paris, France; EMEA, Remote" },
  ],
  ["Milan, Lombardy, Italy", { city: "Milan", country: "IT" }],
  ["Milan", { city: "Milan", country: "IT" }],
  ["Italy, Spain, Remote", { workMode: "remote", eligibleCountries: ["IT", "ES"], country: "IT" }],
  ["Spain, Italy", { workMode: "unknown", city: null, country: "IT" }],
])("a job in '%s' is open to Italy", async (name, expected) => {
  expect((await read({ location: { name } })).postings).toMatchObject([expected]);
});

test.each([
  "Rome, Georgia, USA, Remote",
  "Georgia, USA, Remote",
  "Naples, Florida, USA",
  "Naples, FL, USA",
  "Germany, Remote",
  "Remote",
])("a job in '%s' isn't", async (name) => {
  expect(await read({ location: { name } })).toMatchObject({
    postings: [],
    skipped: 1,
    invalid: 0,
  });
});

test("a place without a country we know is counted as unreadable", async () => {
  expect(await read({ location: { name: "Lantern Bay" } })).toMatchObject({
    postings: [],
    invalid: 1,
  });
});

test("a board of another company fails, whatever its jobs", async () => {
  const jobs = fixture.jobs.map((job) => ({ ...job, company_name: "Fiordo Clinics" }));
  answerWith({ jobs, meta: { total: jobs.length } });
  await expect(board.fetchPage(null, testHttp())).rejects.toThrow("wrong_company");
});

test("a board that says it has more jobs than it sent was cut off", async () => {
  answerWith({ ...fixture, meta: { total: fixture.jobs.length + 1 } });
  await expect(board.fetchPage(null, testHttp())).rejects.toThrow("unexpected_answer");
});

test("an empty board is a page without postings, and another answer fails", async () => {
  answerWith({ jobs: [], meta: { total: 0 } });
  const page = { postings: [], invalid: 0, skipped: 0, next: null };
  expect(await board.fetchPage(null, testHttp())).toEqual(page);
  answerWith({ status: 404, error: "Job not found" });
  await expect(board.fetchPage(null, testHttp())).rejects.toThrow("unexpected_answer");
});
