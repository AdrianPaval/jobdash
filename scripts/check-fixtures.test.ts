import { expect, test } from "vitest";
import { companies } from "../apps/ingest/config/companies";
import { makeFolder, runScript } from "./testing/run-script";

const FIXTURE = "apps/ingest/src/adapters/ashby/fixtures/board.json";
const check = (text: string, file = FIXTURE) =>
  runScript("check-fixtures.ts", [makeFolder({ [file]: text })]);

test.each(companies)(
  "fails when a fixture names $name, its website or its board",
  async (company) => {
    const { name, domain, slug } = company;
    const texts = [
      `{"title": "Engineer at ${name}!"}`,
      `{"title": "Engineer at ${name.toUpperCase()}"}`,
      `{"url": "https://www.${domain}/jobs"}`,
      `{"url": "https://jobs.example/${slug}/1"}`,
    ];
    for (const { code, output } of await Promise.all(texts.map((text) => check(text)))) {
      expect(code, output).toBe(1);
      expect(output).toContain(`${FIXTURE}: names ${name}`);
    }
  },
);

test("looks in the catalog too, and a longer word isn't a company", async () => {
  const [company] = companies;
  const catalog = "packages/core/src/testing/catalog.ts";
  expect((await check(`"${company?.name}"`, catalog)).code).toBe(1);
  expect((await check(`"${company?.name}opolis"`)).code).toBe(0);
});

test("fails when there is nothing to check", async () => {
  expect((await check("{}", "elsewhere/board.json")).code).toBe(1);
});

test("the repo's own fixtures pass", async () => {
  const { code, output } = await runScript("check-fixtures.ts", []);
  expect(code, output).toBe(0);
});
