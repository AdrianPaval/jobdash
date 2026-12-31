import { http as msw, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { network, testHttp } from "../../testing/network";
import type { Company } from "../company";
import fixture from "./fixtures/pontile-studio.json";
import { recruitee } from "./index";

const company: Company = {
  ats: "recruitee",
  slug: "pontile-studio",
  name: "Pontile Studio",
  domain: "pontilestudio.example",
  addedAt: "2026-06-15",
};
const board = recruitee(company);
const [first] = fixture.offers;
const [milano] = first?.locations ?? [];
const berlin = {
  ...milano,
  name: "Berlin",
  city: "Berlin",
  country: "Germany",
  country_code: "DE",
};

const answerWith = (body: object) => {
  network.use(
    msw.get("https://pontile-studio.recruitee.com/api/offers/", () => HttpResponse.json(body)),
  );
};
const read = async (...offers: object[]) => {
  answerWith({ offers: offers.map((fields) => ({ ...first, ...fields })) });
  return board.fetchPage(null, testHttp());
};
const modes = (remote: boolean, hybrid: boolean, on_site: boolean) => ({ remote, hybrid, on_site });

test("keeps the jobs that are ours and open to Italy", async () => {
  answerWith(fixture);
  const { postings, ...rest } = await board.fetchPage(null, testHttp());
  expect(postings.map(({ title, workMode, city }) => [title, workMode, city])).toEqual([
    ["Jetty Software Engineer", "hybrid", "Milano"],
    ["Jetty Platform Engineer", "remote", "Milano"],
  ]);
  expect(rest).toEqual({ invalid: 0, skipped: 2, next: null });
});

test("maps every field of a job, with its closing date", async () => {
  const { postings } = await read({});
  expect(postings).toEqual([
    {
      sourceId: "5001",
      title: "Jetty Software Engineer",
      companyName: "Pontile Studio",
      category: "software",
      url: "https://pontile-studio.recruitee.example/o/jetty-software-engineer",
      applyUrl: "https://pontile-studio.recruitee.example/o/jetty-software-engineer/c/new",
      descriptionHtml:
        "<p>Pontile Studio builds piers. This job is made up.</p>" +
        "<ul><li>You have built pier 5001.</li></ul>",
      hasFullDescription: true,
      workMode: "hybrid",
      eligibleCountries: null,
      locationText: "Milano, Italy",
      city: "Milano",
      country: "IT",
      salaryMin: 38_000,
      salaryMax: 48_000,
      salaryCurrency: "EUR",
      salaryPeriod: "year",
      salaryText: null,
      postedAt: new Date("2026-06-15T06:00:00Z"),
      expiresAt: new Date("2026-07-31T21:59:00Z"),
    },
  ]);
});

test.each([
  [modes(true, true, true), "remote"],
  [modes(false, true, true), "hybrid"],
  [modes(false, false, true), "onsite"],
  [modes(false, false, false), "unknown"],
])("%o is %s", async (fields, workMode) => {
  expect((await read(fields)).postings).toMatchObject([{ workMode }]);
});

test("a job with several places is kept when one of them is in Italy", async () => {
  const { postings } = await read({ locations: [berlin, milano] });
  expect(postings).toMatchObject([
    { city: "Milano", locationText: "Berlin, Germany; Milano, Italy" },
  ]);
  expect(await read({ locations: [berlin] })).toMatchObject({ postings: [], skipped: 1 });
});

test("a job that isn't published is dropped", async () => {
  expect(await read({ status: "closed" })).toMatchObject({ postings: [], skipped: 1 });
});

test("a salary as text counts too", async () => {
  const salary = { min: "2000", max: "2500", period: "month", currency: "EUR" };
  expect((await read({ salary })).postings).toMatchObject([
    { salaryMin: 2000, salaryMax: 2500, salaryPeriod: "month" },
  ]);
});

test("a salary for a period that we don't know is kept as it was written", async () => {
  const salary = { min: 700, max: null, period: "week", currency: "EUR" };
  expect((await read({ salary })).postings).toMatchObject([
    { salaryMin: null, salaryPeriod: null, salaryText: "700 EUR week" },
  ]);
});

test("the department decides when the title says nothing", async () => {
  const { postings } = await read({ title: "Keeper of Piers", department: "Data" });
  expect(postings).toMatchObject([{ category: "data" }]);
});

test.each<[string, object]>([
  ["no title", { title: "" }],
  ["a date that isn't one", { published_at: "soon" }],
  ["a closing date that isn't one", { close_at: "soon" }],
  ["a country that isn't a code", { locations: [{ ...milano, country_code: "Italy" }] }],
])("one bad job is counted and costs no other: %s", async (_name, fields) => {
  const page = await read({ id: 1 }, fields);
  expect(page).toMatchObject({ postings: [{ sourceId: "1" }], invalid: 1 });
});

test("a board with a job of another company is another company's", async () => {
  answerWith({ offers: [...fixture.offers, { ...first, company_name: "Tessera" }] });
  await expect(board.fetchPage(null, testHttp())).rejects.toThrow("wrong_company");
});

test("an empty board is a page without postings, and another answer fails", async () => {
  answerWith({ offers: [] });
  const page = { postings: [], invalid: 0, skipped: 0, next: null };
  expect(await board.fetchPage(null, testHttp())).toEqual(page);
  answerWith({ error: "Not found" });
  await expect(board.fetchPage(null, testHttp())).rejects.toThrow("unexpected_answer");
});
