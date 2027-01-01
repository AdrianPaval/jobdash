import {
  buildFixtureHistory,
  catalogSql,
  insightsSql,
  roleId,
  testCore,
} from "@jobdash/core/testing";
import { createDb } from "@jobdash/db/client";
import type { Page } from "@playwright/test";
import { expectAccessible, expectBigTargets, expectNothingCutOff } from "../checks";
import { expect, removeJobs, test } from "../fixtures";
import type { Messages } from "../messages";

const now = new Date();
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(now.getTime() - days * DAY).toISOString().slice(0, 10);

/** A made-up year, with its weeks. */
test.beforeAll(async ({ app }) => {
  await removeJobs(app);
  await app.DB.exec("DELETE FROM market_day; DELETE FROM market_stat;");
  const history = buildFixtureHistory({ count: 2_400, seed: 2, now });
  await app.DB.exec(catalogSql(createDb(app.DB), history));
  await app.DB.exec(insightsSql(now, new Set()));
});

const filled = (text: string, values: Record<string, string>) =>
  Object.entries(values).reduce((all, [name, value]) => all.replace(`{${name}}`, value), text);
const partsOf = (page: Page, { insights }: Messages) => {
  const panel = page.getByRole("region", { name: insights.newJobs });
  const chart = (title: string) =>
    page.getByRole("group", { name: filled(insights.chartKeys, { title }) });
  const view = (title: string, name: string) =>
    page
      .getByRole("radiogroup", { name: `${insights.view}: ${title}` })
      .getByRole("radio", { name, exact: true });
  return { panel, chart, view };
};

test("a year of new jobs, and how demand for React changed", async ({
  page,
  app,
  signInAs,
  messages,
}) => {
  const { insights } = messages;
  const { panel, chart, view } = partsOf(page, messages);
  const role = await roleId(testCore({ DB: app.DB, FILES: {} as R2Bucket }), "front-end-developer");
  await signInAs("member");
  await page.goto(`/insights?role=${role}&scope=global`);

  // New jobs: every week is a stop for the arrows, and a row of the table.
  const newJobs = chart(insights.newJobs);
  await newJobs.focus();
  await page.keyboard.press("End");
  await expect(newJobs.getByRole("status")).toHaveText(/20\d\d: \d+ /);
  await page.keyboard.press("Escape");
  await expect(newJobs.getByRole("status")).toHaveText("");
  await expect(panel).toContainText("Jobicy"); // the made-up outage, under the chart
  await view(insights.newJobs, insights.table).click();
  const weeks = panel.getByRole("rowheader");
  // The whole weeks of 365 days: one more when today is a Sunday or a Monday.
  expect([51, 52]).toContain(await weeks.count());
  await page.getByRole("radio", { name: insights.spans["6m"], exact: true }).click();
  await expect(page).toHaveURL(/span=6m/);
  await expect(weeks).toHaveCount(26);

  // React: the row opens in place, and the address keeps it.
  const react = page.getByRole("button", { name: /^React($|,)/ });
  await react.focus();
  await page.keyboard.press("Enter");
  await expect(react).toHaveAttribute("aria-expanded", "true");
  await expect(page).toHaveURL(/skill=\d+/);
  const title = filled(insights.trendOf, { skill: "React" });
  await expect(chart(title)).toBeVisible();
  await expect(page.getByText(/[+−]\d+ p/).first()).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.getByRole("main"));

  // Each width shows one drawing, the one that fits.
  for (const [width, most] of [
    [390, 340],
    [820, 780],
    [1366, 940],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    const drawn = await chart(title)
      .locator("svg")
      .evaluateAll((all) =>
        all
          .filter((svg) => svg.getClientRects().length > 0)
          .map((svg) => Number(svg.getAttribute("viewBox")?.split(" ")[2])),
      );
    expect(drawn, `at ${width}px`).toHaveLength(1);
    expect(drawn[0], `at ${width}px`).toBeLessThanOrEqual(most);
  }
  await view(title, insights.table).click();
  await expect(page.getByRole("table", { name: title }).getByRole("rowheader")).toHaveCount(26);
  await expectAccessible(page);

  await page.reload();
  await expect(chart(title)).toBeVisible();
  await expect(
    page.getByRole("link", { name: filled(insights.seeJobs, { skill: "React" }) }),
  ).toHaveAttribute("href", /\/jobs\?q=React&scope=global/);
  await react.press("Enter");
  await expect(chart(title)).toHaveCount(0);
  await expect(page).not.toHaveURL(/skill=/);
});

test("before 30 days of numbers the page says when the trends start, and before 90 the changes", async ({
  page,
  app,
  signInAs,
  messages,
}) => {
  const { insights } = messages;
  const { panel, chart } = partsOf(page, messages);
  await signInAs("user");
  const since = (days: number) =>
    app.DB.exec(
      `UPDATE market_day SET completed_at = CASE WHEN day >= '${daysAgo(days)}' THEN 1 END`,
    );
  await since(29);
  try {
    await page.goto("/insights?role=all&scope=global");
    const starts = new RegExp(insights.waitTitle.replace("{day}", "\\d+ .+ 20\\d\\d"));
    await expect(panel).toContainText(starts);
    await expect(page.getByRole("radiogroup", { name: insights.span, exact: true })).toHaveCount(0);
    const header = page.getByRole("columnheader", {
      name: new RegExp(insights.changeFrom.replace("{day}", "\\d+ .+")),
    });
    await expect(header).toBeVisible();
    await page.getByRole("button", { expanded: false }).first().click();
    await expect(page.getByText(starts)).toHaveCount(2);
    await expectAccessible(page);
    await expectNothingCutOff(page);

    await since(45);
    await page.reload();
    await expect(chart(insights.newJobs)).toBeVisible();
    await expect(header).toBeVisible();
  } finally {
    await app.DB.exec("UPDATE market_day SET completed_at = 1");
  }
});
