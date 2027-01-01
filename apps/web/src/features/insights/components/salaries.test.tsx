import type { MarketSalary } from "@jobdash/core";
import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { expect, test } from "vitest";
import { render } from "vitest-browser-react";
import messages from "../../../../messages/en.json";
import { Salaries } from "./salaries";

const ITALY: MarketSalary = {
  market: "italy_based",
  range: { status: "ok", p25: 31_200, p50: 38_000, p75: 47_900, n: 41 },
  disclosed: { status: "ok", value: 0.36, n: 114 },
};
const THIN: MarketSalary = {
  market: "remote_italy",
  range: { status: "insufficient", n: 12 },
  disclosed: { status: "insufficient", n: 21 },
};
const show = (salaries: MarketSalary[]) =>
  render(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
      <Salaries data={{ salaries, since: null, asOf: "2027-01-01" }} />
    </NextIntlClientProvider>,
  );

test("a market with enough salaries has a range, and the other only says how many it has", async () => {
  const screen = await show([ITALY, THIN]);
  const rows = screen.getByRole("listitem").elements();
  expect(rows[0]?.textContent).toContain(
    "Based in Italysalaries stated: 41 · 36% of 114 jobs state one",
  );
  await expect
    .element(screen.getByText("25th percentile €31k, median €38k, 75th percentile €48k"))
    .toBeInTheDocument();
  expect(rows[1]?.textContent).toBe(
    "Remote, open to Italysalaries stated: 12n = 12, too few to show",
  );
  expect(rows[1]?.querySelector("svg")).toBeNull();
  expect((await axe.run(screen.container)).violations).toEqual([]);

  await screen.getByRole("radio", { name: "Table" }).click();
  const cells = screen.getByRole("row").elements();
  expect(cells.map((row) => [...row.children].map((cell) => cell.textContent))).toEqual([
    [
      "Market",
      "25th percentile",
      "Median",
      "75th percentile",
      "Salaries stated",
      "Jobs stating a salary",
    ],
    ["Based in Italy", "€31k", "€38k", "€48k", "41", "36%"],
    ["Remote, open to Italy", "n = 12, too few to show", "12", "n = 21, too few to show"],
  ]);
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

test("without a single range there is nothing to switch", async () => {
  const screen = await show([THIN]);
  await expect.element(screen.getByText("n = 12, too few to show")).toBeVisible();
  expect(screen.getByRole("radio").elements()).toEqual([]);
});
