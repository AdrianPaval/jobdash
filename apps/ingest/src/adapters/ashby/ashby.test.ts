import { http as msw, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { network, testHttp } from "../../testing/network";
import type { Company } from "../company";
import fixture from "./fixtures/velaria.json";
import { ashby } from "./index";

const company: Company = {
  ats: "ashby",
  slug: "velaria",
  name: "Velaria",
  domain: "velaria.example",
  addedAt: "2026-06-15",
};
const board = ashby(company);
const [first] = fixture.jobs;

const answerWith = (body: unknown) => {
  network.use(
    msw.get("https://api.ashbyhq.com/posting-api/job-board/velaria", ({ request }) =>
      new URL(request.url).searchParams.get("includeCompensation") === "true"
        ? HttpResponse.json(body as object)
        : new HttpResponse(null, { status: 400 }),
    ),
  );
};
/** What the board makes of its first job when that differs in these fields. */
const read = async (fields: object) => {
  answerWith({ jobs: [{ ...first, ...fields }], apiVersion: "1" });
  return board.fetchPage(null, testHttp());
};
const address = (addressLocality: string | null, addressCountry: string | null) => ({
  address: { postalAddress: { addressLocality, addressCountry } },
});

test("keeps the listed jobs that are ours and open to Italy, in one request", async () => {
  answerWith(fixture);
  const { postings, ...rest } = await board.fetchPage(null, testHttp());
  expect(postings.map(({ title, workMode, city }) => [title, workMode, city])).toEqual([
    ["Harbour Software Engineer", "hybrid", "Milano"],
    ["Lighthouse Backend Tech Lead", "onsite", "Torino"],
    ["Orchard Product Designer", "unknown", "Napoli"],
    ["Viaduct Data Engineer", "remote", "Milano"],
  ]);
  expect(rest).toEqual({ invalid: 0, skipped: 4, next: null });
});

test("maps every field of a job", async () => {
  const { postings } = await read({});
  expect(postings).toEqual([
    {
      sourceId: "00000000-0000-4000-8000-000000001001",
      title: "Harbour Software Engineer",
      companyName: "Velaria",
      category: "software",
      url: "https://jobs.ashby.example/velaria/00000000-0000-4000-8000-000000001001",
      applyUrl:
        "https://jobs.ashby.example/velaria/00000000-0000-4000-8000-000000001001/application",
      descriptionHtml: first?.descriptionHtml,
      hasFullDescription: true,
      workMode: "hybrid",
      eligibleCountries: null,
      locationText: "Milano, Italy",
      city: "Milano",
      country: "IT",
      salaryMin: 45_000,
      salaryMax: 60_000,
      salaryCurrency: "EUR",
      salaryPeriod: "year",
      salaryText: null,
      postedAt: new Date("2026-06-15T08:00:00Z"),
      expiresAt: null,
    },
  ]);
});

test("a hybrid job isn't remote, though Ashby calls it so", async () => {
  const { postings } = await read({ isRemote: true, workplaceType: "Hybrid" });
  expect(postings[0]?.workMode).toBe("hybrid");
});

test("an unlisted job is skipped, and one that doesn't say so is unreadable", async () => {
  expect(await read({ isListed: false })).toMatchObject({ postings: [], skipped: 1, invalid: 0 });
  expect(await read({ isListed: undefined })).toMatchObject({ postings: [], invalid: 1 });
});

test("a job in several places is in the Italian one, and says them all", async () => {
  const { postings } = await read({
    location: "Paris, France",
    ...address("Paris", "France"),
    secondaryLocations: [
      { location: "Lisbon, Portugal", ...address(null, "Portugal") },
      { location: "Milano, Italy", ...address("Milano", "Italy") },
    ],
  });
  expect(postings).toMatchObject([
    {
      workMode: "hybrid",
      eligibleCountries: null,
      city: "Milano",
      country: "IT",
      locationText: "Paris, France; Lisbon, Portugal; Milano, Italy",
    },
  ]);
});

test.each<[string, object, string[]]>([
  ["Italy", address(null, "Italy"), ["IT"]],
  ["Remote - Worldwide", address(null, null), []],
])("a remote job is kept from %s", async (location, fields, eligibleCountries) => {
  const { postings } = await read({ workplaceType: "Remote", location, ...fields });
  expect(postings).toMatchObject([{ workMode: "remote", eligibleCountries }]);
});

test("a remote job is kept when it is open to the EU", async () => {
  const { postings } = await read({
    workplaceType: "Remote",
    location: "Remote (EU)",
    address: null,
  });
  expect(postings[0]?.eligibleCountries).toHaveLength(27);
  expect(postings[0]).toMatchObject({ city: null, country: null });
});

test.each<[string, object]>([
  ["remote in another country", { workplaceType: "Remote", ...address("Berlin", "Germany") }],
  [
    "remote, without saying where from",
    { workplaceType: "Remote", location: "Remote", address: null },
  ],
  [
    "remote from America's Georgia",
    { workplaceType: "Remote", ...address("Rome", "United States") },
  ],
  ["in an office abroad", { workplaceType: "Hybrid", ...address("Berlin", "Germany") }],
  ["in an office in the EU", { workplaceType: "OnSite", location: "Europe", address: null }],
])("a job that can't be done from Italy is dropped: %s", async (_name, fields) => {
  expect(await read(fields)).toMatchObject({ postings: [], skipped: 1, invalid: 0 });
});

test.each<[string, object]>([
  ["a country we can't read", address("Milano", "Italian Republic")],
  ["a new work mode", { workplaceType: "Sometimes" }],
  ["no title", { title: "" }],
  ["a date that isn't one", { publishedAt: "soon" }],
  ["a link that isn't one", { jobUrl: "javascript:alert(1)" }],
])(
  "is counted as unreadable, so that a changed board can't drop its jobs in silence: %s",
  async (_name, fields) => {
    expect(await read(fields)).toMatchObject({ postings: [], invalid: 1 });
  },
);

test.each<[string, string, string, string | undefined]>([
  ["Harbour Keeper", "Tech", "Engineering", "software"],
  ["Harbour Keeper", "Product", "Product Management", "product"],
  ["Harbour Keeper", "Engineering", "Harbour Affairs", "software"],
  ["Harbour Keeper", "Operations", "Harbour Affairs", undefined],
  ["Data Engineer", "Growth", "Marketing", "data"],
  ["Talent Acquisition Partner", "Engineering", "Engineering", undefined],
  ["Field Business Developer - Milan", "Engineering", "Engineering", undefined],
  ["Backend Tech Lead - Harbour", "Growth", "Growth", "software"],
])(
  "the title decides, and the department only when it says nothing: %s in %s, %s",
  async (title, department, team, category) => {
    const { postings } = await read({ title, department, team });
    expect(postings[0]?.category).toBe(category);
  },
);

const paid = (component: object) => ({
  shouldDisplayCompensationOnJobPostings: true,
  compensation: {
    summaryComponents: [
      {
        compensationType: "Salary",
        interval: "1 YEAR",
        currencyCode: "EUR",
        minValue: 30_000,
        maxValue: 35_000,
        ...component,
      },
    ],
  },
});
const none = { salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null };

test.each<[string, object, object]>([
  ["by the month", paid({ interval: "1 MONTH" }), { salaryMin: 30_000, salaryPeriod: "month" }],
  ["one amount", paid({ maxValue: null }), { salaryMin: 30_000, salaryMax: null }],
  ["no amounts", paid({ minValue: null, maxValue: null }), { ...none, salaryText: null }],
  ["only a bonus", paid({ compensationType: "Bonus" }), { ...none, salaryText: null }],
  [
    "for another time",
    paid({ interval: "2 WEEK" }),
    { ...none, salaryText: "30000–35000 EUR 2 WEEK" },
  ],
  [
    "that the company hides",
    { ...paid({}), shouldDisplayCompensationOnJobPostings: false },
    { ...none, salaryText: null },
  ],
])("a salary %s", async (_name, fields, expected) => {
  expect((await read(fields)).postings[0]).toMatchObject(expected);
});

test("an empty board is a page without postings", async () => {
  answerWith({ jobs: [], apiVersion: "1" });
  const page = { postings: [], invalid: 0, skipped: 0, next: null };
  expect(await board.fetchPage(null, testHttp())).toEqual(page);
});

test("a board whose jobs never name the company is another company's", async () => {
  const jobs = fixture.jobs.map((job) => ({ ...job, descriptionPlain: "Tessera builds roofs." }));
  answerWith({ jobs, apiVersion: "1" });
  await expect(board.fetchPage(null, testHttp())).rejects.toThrow("wrong_company");
});

test("an answer that isn't a board fails the page", async () => {
  answerWith({ error: "Busy" });
  await expect(board.fetchPage(null, testHttp())).rejects.toThrow("unexpected_answer");
});
