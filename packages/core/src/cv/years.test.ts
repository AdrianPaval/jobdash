import { expect, test } from "vitest";
import { suggestYears, usesOf } from "./years";

const REACT = 3;
const job = (start: string | null, end: string | null, skillIds = [REACT]) => ({
  ...{ start, end, skillIds },
});
const suggest = (...jobs: ReturnType<typeof job>[]) =>
  suggestYears(jobs, REACT, { today: "2026-12", max: 40 });

// ADR 0026, "Skills": the union of the dates of the tagged jobs.
test.each([
  ["one job", [job("2020-01", "2021-12")], 2, 1],
  ["a job that goes on, up to this month", [job("2024-01", null)], 3, 1],
  ["a year alone, from January to December", [job("2020", "2021")], 2, 1],
  ["a job inside another one", [job("2018-01", "2021-12"), job("2019-01", "2019-12")], 4, 2],
  ["two jobs that overlap by a year", [job("2020-01", "2021-12"), job("2021-01", "2022-12")], 3, 2],
  [
    "the same jobs in the other order",
    [job("2021-01", "2022-12"), job("2020-01", "2021-12")],
    3,
    2,
  ],
  ["a gap between two jobs", [job("2015-01", "2015-12"), job("2020-01", "2020-12")], 2, 2],
  [
    "parts of a year that come to one",
    [job("2019-01", "2019-06"), job("2020-01", "2020-06")],
    1,
    2,
  ],
  ["one month short of two years", [job("2020-01", "2021-11")], 1, 1],
  ["under a year", [job("2026-05", null)], 0, 1],
  ["an end that is still to come", [job("2026-01", "2030-12")], 1, 1],
  ["a job without the tag beside it", [job("2020", "2020"), job("2010", "2019", [7])], 1, 1],
  ["a job without a start beside it", [job("2020", "2020"), job(null, "2019")], 1, 1],
  ["more than a skill can have", [job("1970", null)], 40, 1],
])("%s", (_, jobs, years, roles) => {
  expect(suggest(...jobs)).toEqual({ years, roles });
});

test("nothing is suggested without a tagged job that has begun", () => {
  expect(suggest()).toBeNull();
  expect(suggest(job("2020", null, []))).toBeNull();
  expect(suggest(job(null, null))).toBeNull();
  expect(suggest(job("2028", null))).toBeNull();
});

test("jobs and projects with the tag are counted apart, with or without dates", () => {
  const content = {
    experience: [job("2020", null), job(null, null)],
    projects: [job("2020", null)],
  };
  expect(usesOf(content, REACT)).toEqual({ roles: 2, projects: 1 });
  expect(usesOf(content, 7)).toEqual({ roles: 0, projects: 0 });
});
