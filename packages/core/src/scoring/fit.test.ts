import { expect, test } from "vitest";
import { fitOf } from "./fit";

const skills = (count: number, isOnCv: (rank: number) => boolean, demand = 0.5) =>
  Array.from({ length: count }, (_, n) => ({ demand, isOnCv: isOnCv(n + 1) }));

test("the figure is the covered demand over all of it, not a count of skills", () => {
  // Python and Java are missing. English is asked for in 25% of the jobs, and counts half (ADR 0020).
  const market = [
    { demand: 0.39, isOnCv: false },
    { demand: 0.31, isOnCv: false },
    { demand: 0.23, isOnCv: true },
    { demand: 0.125, isOnCv: true },
  ];
  expect(fitOf(market)).toEqual({ percent: 34, covered: 2, of: 4 });
});

test("a skill outside the top 30 changes nothing", () => {
  const top = skills(50, (rank) => rank <= 15);
  expect(fitOf(top)).toEqual({ percent: 50, covered: 15, of: 30 });
  expect(fitOf(skills(50, (rank) => rank <= 15 || rank > 30))).toEqual(fitOf(top));
  expect(fitOf(skills(50, (rank) => rank <= 15 || rank === 30))).toEqual({
    percent: 53,
    covered: 16,
    of: 30,
  });
});

test("a whole number, halves up, and nothing asked is nothing covered", () => {
  expect(fitOf(skills(8, (rank) => rank === 1)).percent).toBe(13); // 12.5
  expect(fitOf([])).toEqual({ percent: 0, covered: 0, of: 0 });
});
