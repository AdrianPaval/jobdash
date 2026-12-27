import { http as msw, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { network, testHttp } from "../../testing/network";
import type { Company } from "../company";
import fixture from "./fixtures/cantiere-nove.json";
import { lever } from "./index";

const company: Company = {
  ats: "lever",
  slug: "cantiere-nove",
  name: "Cantiere Nove",
  hostRegion: "eu",
  domain: "cantierenove.example",
  addedAt: "2026-06-15",
};
const board = lever(company);
const [first] = fixture;

const answerWith = (body: unknown, host = "api.eu.lever.co") => {
  network.use(
    msw.get(`https://${host}/v0/postings/cantiere-nove`, ({ request }) =>
      new URL(request.url).searchParams.get("mode") === "json"
        ? HttpResponse.json(body as object)
        : new HttpResponse(null, { status: 400 }),
    ),
  );
};
const read = async (fields: object) => {
  answerWith([{ ...first, ...fields }]);
  return board.fetchPage(null, testHttp());
};
const at = (location: string, allLocations = [location]) => ({
  categories: { department: "Engineering", team: "Engineering", location, allLocations },
});

test("keeps the jobs that are ours and open to Italy, from the EU's host in one request", async () => {
  answerWith(fixture);
  const { postings, ...rest } = await board.fetchPage(null, testHttp());
  expect(postings.map(({ title, workMode, city }) => [title, workMode, city])).toEqual([
    ["Breakwater Software Engineer", "remote", "Milano"],
    ["Breakwater Machine Learning Engineer", "hybrid", "Roma"],
    ["Slipway IT Support Specialist", "onsite", "Torino"],
  ]);
  expect(rest).toEqual({ invalid: 0, skipped: 2, next: null });
});

test("a company outside the EU's host is read from the other one", async () => {
  answerWith(fixture, "api.lever.co");
  const { ats, slug, name, domain, addedAt } = company;
  const { postings } = await lever({ ats, slug, name, domain, addedAt }).fetchPage(
    null,
    testHttp(),
  );
  expect(postings).toHaveLength(3);
});

test("maps every field of a job, with the whole description", async () => {
  const { postings } = await read({ lists: [{ text: "Tools & tides", content: "<li>Rope</li>" }] });
  expect(postings).toEqual([
    {
      sourceId: "00000000-0000-4000-9000-000000003001",
      title: "Breakwater Software Engineer",
      companyName: "Cantiere Nove",
      category: "software",
      url: "https://jobs.eu.lever.example/cantiere-nove/00000000-0000-4000-9000-000000003001",
      applyUrl:
        "https://jobs.eu.lever.example/cantiere-nove/00000000-0000-4000-9000-000000003001/apply",
      descriptionHtml:
        "<div>Cantiere Nove mends boats. This job is made up.</div>" +
        "<h3>Tools &amp; tides</h3><ul><li>Rope</li></ul>" +
        "<div>Cantiere Nove answers every letter.</div>",
      hasFullDescription: true,
      workMode: "remote",
      eligibleCountries: ["IT"],
      locationText: "Milano; London",
      city: "Milano",
      country: null, // we don't know where London is
      salaryMin: 40_000,
      salaryMax: 55_000,
      salaryCurrency: "EUR",
      salaryPeriod: "year",
      salaryText: null,
      postedAt: new Date("2026-06-14T08:00:00Z"),
      expiresAt: null,
    },
  ]);
});

test.each([
  ["onsite", "onsite"],
  ["on-site", "onsite"],
  ["hybrid", "hybrid"],
  ["remote", "remote"],
  ["unspecified", "unknown"],
])("the work mode '%s' is %s", async (workplaceType, workMode) => {
  expect((await read({ workplaceType })).postings).toMatchObject([{ workMode }]);
});

test.each<[string, object]>([
  ["remote in another country", { workplaceType: "remote", country: "GB", ...at("London") }],
  ["in an office abroad", { workplaceType: "hybrid", country: "ES", ...at("Madrid") }],
  [
    "remote, without saying where from",
    { workplaceType: "remote", country: null, ...at("Remote") },
  ],
])("a job that can't be done from Italy is dropped: %s", async (_name, fields) => {
  expect(await read(fields)).toMatchObject({ postings: [], skipped: 1, invalid: 0 });
});

test("a remote job without a country is kept when its place is Europe", async () => {
  const { postings } = await read({
    workplaceType: "remote",
    country: null,
    ...at("Remote - Europe"),
  });
  expect(postings[0]?.eligibleCountries).toContain("IT");
});

test.each<[string, object]>([
  ["a new work mode", { workplaceType: "sometimes" }],
  ["a country that isn't a code", { country: "Italy" }],
  ["a place we don't know and no country", { ...at("Lantern Bay"), country: null }],
  ["no title", { text: "" }],
])("is counted as unreadable: %s", async (_name, fields) => {
  expect(await read(fields)).toMatchObject({ postings: [], invalid: 1 });
});

test.each<[string, object, object]>([
  ["by the hour", { interval: "per-hour-wage" }, { salaryMin: 40_000, salaryPeriod: "hour" }],
  ["once", { interval: "one-time" }, { salaryMin: null, salaryText: "40000–55000 EUR one-time" }],
])("a salary %s", async (_name, fields, expected) => {
  const { postings } = await read({ salaryRange: { ...first?.salaryRange, ...fields } });
  expect(postings).toMatchObject([expected]);
});

test("a remote job with a place we can't read has no country, so it is never linked", async () => {
  const whole = await read({ ...at("Milano", ["Milano", "Germany"]), country: "IT" });
  expect(whole.postings[0]).toMatchObject({ eligibleCountries: ["IT", "DE"], country: "IT" });
  const part = await read({ ...at("Milano", ["Milano", "Lantern Bay"]), country: "IT" });
  expect(part.postings[0]).toMatchObject({ eligibleCountries: ["IT"], country: null });
});

test("a job is kept when its place in Italy isn't the first one", async () => {
  const { postings } = await read({
    ...at("Lantern Bay", ["Lantern Bay", "Milan"]),
    country: "ES",
    workplaceType: "hybrid",
  });
  expect(postings).toMatchObject([{ workMode: "hybrid", city: "Milan", country: "IT" }]);
});

test.each([
  ["Milan, Italy", "Milan"],
  ["Italy", null],
  ["Lantern Bay", "Lantern Bay"],
])("the city of %s, in Italy, is %s", async (location, city) => {
  const { postings } = await read({ ...at(location), country: "IT" });
  expect(postings).toMatchObject([{ city, country: "IT" }]);
});

test("a board whose jobs never name the company is another company's", async () => {
  const text = { descriptionPlain: "Tessera builds roofs.", additionalPlain: "" };
  answerWith(fixture.map((job) => ({ ...job, ...text })));
  await expect(board.fetchPage(null, testHttp())).rejects.toThrow("wrong_company");
});

test("a company named like a common word is not found in other words, or in one job of many", async () => {
  const ondaBoard = lever({ ...company, name: "Onda" });
  const about = (text: string) => ({ ...first, descriptionPlain: text, additionalPlain: "" });
  const other = about("La seconda onda: Ondaline builds roofs.");
  answerWith([other, other]);
  await expect(ondaBoard.fetchPage(null, testHttp())).rejects.toThrow("wrong_company");
  answerWith([about("Onda is a client of ours."), other]);
  await expect(ondaBoard.fetchPage(null, testHttp())).rejects.toThrow("wrong_company");
  answerWith([about("At Onda we mend boats."), about("Onda, by the sea."), other]);
  expect((await ondaBoard.fetchPage(null, testHttp())).postings).toHaveLength(3);
});

test("an empty board is a page without postings, and another answer fails", async () => {
  answerWith([]);
  const page = { postings: [], invalid: 0, skipped: 0, next: null };
  expect(await board.fetchPage(null, testHttp())).toEqual(page);
  answerWith({ ok: false, error: "Document not found" });
  await expect(board.fetchPage(null, testHttp())).rejects.toThrow("unexpected_answer");
});
