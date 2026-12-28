import { http as msw, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { network, testHttp } from "../../testing/network";
import page1 from "./fixtures/page-1.json";
import page2 from "./fixtures/page-2.json";
import { jobicy } from "./index";
import { recorded } from "./recorded";

const FEED = "https://jobicy.com/api/jobs";

/** Jobicy answers one page with these jobs. */
const answerWith = (jobs: unknown[], nextCursor: string | null = null) => {
  network.use(msw.get(FEED, () => HttpResponse.json({ ...page1, jobs, nextCursor })));
};
const [first] = page1.jobs;
const software = { ...first, jobIndustry: ["Software Engineering"] };

test("reads the feed page by page and keeps the allowlist only", async () => {
  network.use(
    msw.get(FEED, ({ request }) => {
      const { searchParams } = new URL(request.url);
      expect(searchParams.get("count")).toBe("100");
      return HttpResponse.json(searchParams.get("cursor") === "page-2" ? page2 : page1);
    }),
  );
  const one = await jobicy.fetchPage(null, testHttp());
  expect(one).toMatchObject({ invalid: 0, skipped: 5, next: "page-2" });
  expect(one.postings.map(({ title, category }) => [title, category])).toEqual([
    ["Lighthouse Product Keeper", "product"],
    ["Orchard Data Keeper", "data"],
    ["Foundry Software Keeper", "software"],
  ]);
  const two = await jobicy.fetchPage("page-2", testHttp());
  expect(two).toMatchObject({ invalid: 0, skipped: 5, next: null });
  expect(two.postings.map(({ category }) => category)).toEqual([
    "security",
    "devops",
    "it_support",
  ]);
});

test("maps every field of an item", async () => {
  answerWith([
    {
      ...software,
      id: 7,
      url: "https://jobicy.example/jobs/7",
      jobTitle: " Boat Engineer ",
      companyName: "Fiordo",
      jobGeo: "Italy,  UK",
      jobDescription: "<p>Boats</p>",
      pubDate: "2026-06-15T06:31:19+00:00",
      expiryDate: "2026-07-15T23:59:59+00:00",
      salaryMin: 50_000,
      salaryMax: 65_000,
      salaryCurrency: "EUR",
      salaryPeriod: "yearly",
    },
  ]);
  const { postings } = await jobicy.fetchPage(null, testHttp());
  expect(postings).toEqual([
    {
      sourceId: "7",
      title: "Boat Engineer",
      companyName: "Fiordo",
      category: "software",
      url: "https://jobicy.example/jobs/7",
      applyUrl: "https://jobicy.example/jobs/7",
      descriptionHtml: "<p>Boats</p>",
      hasFullDescription: true,
      workMode: "remote",
      eligibleCountries: ["IT", "GB"],
      locationText: "Italy, UK",
      city: null,
      country: null,
      salaryMin: 50_000,
      salaryMax: 65_000,
      salaryCurrency: "EUR",
      salaryPeriod: "year",
      salaryText: null,
      postedAt: new Date("2026-06-15T06:31:19Z"),
      expiresAt: new Date("2026-07-15T23:59:59Z"),
    },
  ]);
});

test.each([
  ["Anywhere", []],
  ["Atlantis", null],
  ["Remote", []],
  ["Remote, USA", ["US"]],
  ["Remote, Atlantis", null],
  ["Bosnia and Herzegovina", ["BA"]],
  ["Italy and Spain", ["IT", "ES"]],
  ["Atlantis, Italy", ["IT"]],
  ["Türkiye, UAE", ["TR", "AE"]],
])("reads the location %s", async (jobGeo, countries) => {
  answerWith([{ ...software, jobGeo }]);
  const { postings } = await jobicy.fetchPage(null, testHttp());
  expect(postings[0]?.eligibleCountries).toEqual(countries);
});

test("Europe and EMEA include Italy, the USA and LATAM don't", async () => {
  answerWith(["Europe", "EMEA", "USA", "LATAM"].map((jobGeo, id) => ({ ...software, id, jobGeo })));
  const { postings } = await jobicy.fetchPage(null, testHttp());
  const open = postings.map(({ eligibleCountries }) => eligibleCountries?.includes("IT"));
  expect(open).toEqual([true, true, false, false]);
});

test("of Product & Operations, only product jobs are kept", async () => {
  const jobIndustry = ["Product & Operations"];
  answerWith([
    { ...software, jobIndustry, jobTitle: "Senior Product Manager" },
    { ...software, jobIndustry, jobTitle: "Warehouse Supervisor" },
  ]);
  const { postings, skipped } = await jobicy.fetchPage(null, testHttp());
  expect([postings.length, skipped]).toEqual([1, 1]);
});

test("a malformed item is counted and the others are kept", async () => {
  const bad = [
    null,
    { ...software, jobTitle: "" },
    { ...software, url: "javascript:alert(1)" },
    { ...software, pubDate: "yesterday" },
  ];
  answerWith([software, ...bad]);
  const { postings, invalid } = await jobicy.fetchPage(null, testHttp());
  expect([postings.length, invalid]).toEqual([1, 4]);
});

test("a renamed field makes every item invalid", async () => {
  answerWith(page1.jobs.map(({ jobTitle, ...rest }) => ({ ...rest, title: jobTitle })));
  expect(await jobicy.fetchPage(null, testHttp())).toMatchObject({ postings: [], invalid: 8 });
});

test("a category we have never seen is invalid, so that a renamed one is noticed", async () => {
  answerWith([{ ...software, jobIndustry: ["Software & AI Engineering"] }]);
  expect(await jobicy.fetchPage(null, testHttp())).toMatchObject({ invalid: 1, skipped: 0 });
});

test("an empty feed is a page without postings", async () => {
  answerWith([]);
  expect(await jobicy.fetchPage(null, testHttp())).toEqual({
    postings: [],
    invalid: 0,
    skipped: 0,
    next: null,
  });
});

test("asks which postings are still open, and an unknown one is neither open nor closed", async () => {
  network.use(
    msw.get(`${FEED}/status`, ({ request }) => {
      expect(new URL(request.url).searchParams.get("ids")).toBe("1,2,3");
      const jobs = ["active", "closed", "unknown"].map((status, n) => ({ id: n + 1, status }));
      return HttpResponse.json({ count: 3, jobs, success: true });
    }),
  );
  expect(await jobicy.checkOpen?.ask(["1", "2", "3"], testHttp())).toEqual({
    open: ["1"],
    closed: ["2"],
  });
});

test("outside production a check gets through with the ids of the test jobs", async () => {
  network.use(
    msw.get(`${FEED}/status`, ({ request }) => recorded(new URL(request.url), Date.now())),
  );
  expect(await jobicy.checkOpen?.ask(["1", "catalog-2"], testHttp())).toEqual({
    open: ["1"],
    closed: [],
  });
});

test("a status we have never seen fails the check, and closes nothing", async () => {
  const jobs = [{ id: 1, status: "gone" }];
  network.use(msw.get(`${FEED}/status`, () => HttpResponse.json({ jobs })));
  await expect(jobicy.checkOpen?.ask(["1"], testHttp())).rejects.toThrow("unexpected_answer");
});

test("an answer without a list of jobs fails the page", async () => {
  network.use(msw.get(FEED, () => HttpResponse.json({ success: false, error: "Busy" })));
  await expect(jobicy.fetchPage(null, testHttp())).rejects.toThrow("unexpected_answer");
});
