import { http as msw, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { network, testHttp } from "../../testing/network";
import type { Company } from "../company";
import fixture from "./fixtures/altopiano.json";
import { workable } from "./index";

const company: Company = {
  ats: "workable",
  slug: "altopiano",
  name: "Altopiano",
  domain: "altopiano.example",
  addedAt: "2026-06-15",
};
const board = workable(company);
const [first] = fixture.jobs;
const milan = {
  country: "Italy",
  countryCode: "IT",
  city: "Milan",
  region: "Metropolitan City of Milan",
  hidden: false,
};
const madrid = { ...milan, country: "Spain", countryCode: "ES", city: "Madrid", region: "" };

const answerWith = (body: object) => {
  network.use(
    msw.get("https://www.workable.com/api/accounts/altopiano", ({ request }) =>
      new URL(request.url).searchParams.get("details") === "true"
        ? HttpResponse.json(body)
        : new HttpResponse(null, { status: 400 }),
    ),
  );
};
const read = async (...jobs: object[]) => {
  answerWith({ ...fixture, jobs: jobs.map((fields) => ({ ...first, ...fields })) });
  return board.fetchPage(null, testHttp());
};

test("keeps the jobs that are ours and open to Italy, each once however many cities it has", async () => {
  answerWith(fixture);
  const { postings, ...rest } = await board.fetchPage(null, testHttp());
  expect(postings.map(({ title, workMode, city }) => [title, workMode, city])).toEqual([
    ["Beacon Data Engineer", "unknown", "Milan"],
    ["Beacon Backend Developer", "remote", "Milan"],
  ]);
  expect(rest).toEqual({ invalid: 0, skipped: 2, next: null });
});

test("maps every field of a job", async () => {
  answerWith(fixture);
  const { postings } = await board.fetchPage(null, testHttp());
  expect(postings[0]).toEqual({
    sourceId: "A1B2C3D401",
    title: "Beacon Data Engineer",
    companyName: "Altopiano",
    category: "data",
    url: "https://apply.workable.example/j/A1B2C3D401",
    applyUrl: "https://apply.workable.example/j/A1B2C3D401/apply",
    descriptionHtml:
      "<p>Altopiano draws maps of the sea. This job is made up.</p><ul><li>Draw map 1.</li></ul>",
    hasFullDescription: true,
    workMode: "unknown",
    eligibleCountries: null,
    locationText: "Milan, Italy; Cagliari, Italy",
    city: "Milan",
    country: "IT",
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    salaryText: null,
    postedAt: new Date("2026-06-15T00:00:00Z"),
    expiresAt: null,
  });
});

test("the address that is documented leads to another one, and that one is read", async () => {
  network.use(
    msw.get("https://www.workable.com/api/accounts/altopiano", () =>
      HttpResponse.redirect("https://apply.workable.com/widget/altopiano", 302),
    ),
    msw.get("https://apply.workable.com/widget/altopiano", () => HttpResponse.json(fixture)),
  );
  expect((await board.fetchPage(null, testHttp())).postings).toHaveLength(2);
});

test("a job in Italy and abroad is in Italy, whichever comes first", async () => {
  const { postings } = await read({ locations: [madrid] }, { locations: [milan] });
  expect(postings).toMatchObject([
    { city: "Milan", country: "IT", locationText: "Madrid, Spain; Milan, Italy" },
  ]);
});

test("a place that the employer hides isn't shown, and doesn't count", async () => {
  const hidden = { ...milan, city: "Cagliari", hidden: true };
  const { postings } = await read({ locations: [hidden, milan] });
  expect(postings).toMatchObject([{ locationText: "Milan, Italy" }]);
  expect(await read({ locations: [hidden, madrid] })).toMatchObject({ postings: [], skipped: 1 });
});

test("a job whose places are all hidden is dropped", async () => {
  const page = await read({ locations: [{ ...milan, hidden: true }] });
  expect(page).toMatchObject({ postings: [], skipped: 1, invalid: 0 });
});

test("a remote job is open to its own country only", async () => {
  const { postings } = await read({ telecommuting: true, locations: [milan] });
  expect(postings).toMatchObject([{ workMode: "remote", eligibleCountries: ["IT"] }]);
  const abroad = await read({ telecommuting: true, locations: [madrid] });
  expect(abroad).toMatchObject({ postings: [], skipped: 1 });
});

test("a city is shown without the spaces around it", async () => {
  const { postings } = await read({ locations: [{ ...milan, city: "Milan " }] });
  expect(postings).toMatchObject([{ city: "Milan", locationText: "Milan, Italy" }]);
});

test("a place without a code goes by the country's name", async () => {
  const { postings } = await read({ locations: [{ ...milan, countryCode: "", city: "" }] });
  expect(postings).toMatchObject([{ city: null, country: "IT", locationText: "Italy" }]);
});

test("the department decides when the title says nothing", async () => {
  const { postings } = await read({ title: "Keeper of Charts", department: "Data" });
  expect(postings).toMatchObject([{ category: "data" }]);
});

test.each<[string, object]>([
  ["no title", { title: " " }],
  ["a date that isn't one", { published_on: "yesterday" }],
  ["a place we don't know", { locations: [{ ...milan, countryCode: "", country: "Lantern" }] }],
  ["a country code that isn't one", { locations: [{ ...milan, countryCode: "Italy" }] }],
  ["no id", { shortcode: undefined }],
])("one bad job is counted and costs no other: %s", async (_name, fields) => {
  const page = await read({ shortcode: "GOOD" }, fields);
  expect(page).toMatchObject({ postings: [{ sourceId: "GOOD" }], invalid: 1 });
});

test("a board under another company's name is another company's", async () => {
  answerWith({ ...fixture, name: "Altopiano Hotels" });
  await expect(board.fetchPage(null, testHttp())).rejects.toThrow("wrong_company");
  answerWith({ ...fixture, name: " altopiano" });
  expect((await board.fetchPage(null, testHttp())).postings).toHaveLength(2);
});

test("an empty board is a page without postings, and another answer fails", async () => {
  answerWith({ ...fixture, jobs: [] });
  const page = { postings: [], invalid: 0, skipped: 0, next: null };
  expect(await board.fetchPage(null, testHttp())).toEqual(page);
  answerWith({ error: "Not found" });
  await expect(board.fetchPage(null, testHttp())).rejects.toThrow("unexpected_answer");
});
