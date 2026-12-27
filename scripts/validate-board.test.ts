import { join } from "node:path";
import { expect, test } from "vitest";
import { companies } from "../apps/ingest/config/companies";
import fixture from "../apps/ingest/src/adapters/ashby/fixtures/velaria.json";
import { makeFolder, runScript } from "./testing/run-script";

/** A board of the list, with a saved answer in place of a request. */
const company = companies.find(({ ats }) => ats === "ashby");
const key = `ashby:${company?.slug}`;
const validate = (answer: unknown) => {
  const folder = makeFolder({ "answer.json": JSON.stringify(answer) });
  return runScript("validate-board.ts", [key, "--file", join(folder, "answer.json")]);
};
const named = (name = "") =>
  fixture.jobs.map((job) => ({ ...job, descriptionPlain: `${name} mends boats.` }));

test("passes a board whose jobs name the company, and says how many we would keep", async () => {
  const { code, output } = await validate({ jobs: named(company?.name) });
  expect(code, output).toBe(0);
  expect(output).toContain(`${key}: 8 jobs, 4 to keep, 4 not for us, 0 unreadable`);
  expect(output, "real titles only on request").not.toContain("Harbour");
});

test("fails another company's board, an empty one and one that we can't read", async () => {
  const [other, empty, unreadable] = await Promise.all([
    validate({ jobs: named("Tessera") }),
    validate({ jobs: [] }),
    validate({ jobs: named(company?.name).map((job) => ({ ...job, isListed: undefined })) }),
  ]);
  expect([other.code, empty.code, unreadable.code]).toEqual([1, 1, 1]);
  expect(other.output).toContain("another one's board");
  expect(empty.output).toContain("no jobs");
  expect(unreadable.output).toContain("unreadable");
});

test("fails for a board that isn't on the list, without asking for it", async () => {
  const { code, output } = await runScript("validate-board.ts", ["ashby:nobody"]);
  expect(code).toBe(1);
  expect(output).toContain("Not on the company list: ashby:nobody");
});
