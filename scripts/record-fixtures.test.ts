import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { makeFolder, runScript } from "./testing/run-script";

/** An invented response in Jobicy's shape, standing in for a real one. */
const JOB = {
  id: 4242,
  url: "https://jobs.invented.example/4242-chief-teapot-officer",
  jobTitle: "Chief Teapot Officer",
  companyName: "Invented Teapots Ltd",
  jobIndustry: ["Software Engineering"],
  jobGeo: "Italy, UK",
  jobDescription:
    '<p class="lead">We need a person who can <a href="https://teapots.example/x">pour tea politely</a>. <tilda@teapots.example></p>',
  pubDate: "2026-05-04T10:11:12+00:00",
  salaryMin: 12345,
  salaryPeriod: "yearly",
};
const record = async (job: object) => {
  const folder = makeFolder({ "real.json": JSON.stringify({ apiVersion: "2", jobs: [job] }) });
  const args = ["jobicy", "--file", join(folder, "real.json"), "--out", folder];
  const { code, output } = await runScript("record-fixtures.ts", args);
  return { code, output, read: () => readFileSync(join(folder, "page-1.json"), "utf8") };
};

test("keeps the structure and replaces everything that says which job it was", async () => {
  const { code, output, read } = await record(JOB);
  expect(code, output).toBe(0);
  const recorded = read();
  expect(recorded).not.toMatch(/tilda|teapot|invented|4242|pour|tea |lead|10:11|12345/i);
  const [job] = (JSON.parse(recorded) as { jobs: Record<string, unknown>[] }).jobs;
  expect(Object.keys(job ?? {})).toEqual(Object.keys(JOB));
  expect(job).toMatchObject({ jobIndustry: ["Software Engineering"], jobGeo: "Italy, UK" });
  expect(job?.jobDescription).toMatch(
    /^<p>.+<a href="https:\/\/company\.example\/">.+<\/a>.+<\/p>$/,
  );
});

test("stops at a field it doesn't know, naming only the field", async () => {
  const { code, output, read } = await record({ ...JOB, recruiterName: "Tilda Teapot" });
  expect(code).toBe(1);
  expect(output).toContain("recruiterName");
  expect(output).not.toContain("Tilda");
  expect(read).toThrow();
});
