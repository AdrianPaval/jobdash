import { buildFixtureHistory, catalogSql, makeCv, roleId, testCore } from "@jobdash/core/testing";
import { createDb } from "@jobdash/db/client";
import type { Page } from "@playwright/test";
import { expectAccessible, expectBigTargets, expectNothingCutOff } from "../checks";
import { expect, removeJobs, test } from "../fixtures";
import type { Messages } from "../messages";

const today = () => new Date().toISOString().slice(0, 10);

/** The numbers of a year of closed jobs, half of them for frontend developers. */
test.beforeAll(async ({ app }) => {
  await removeJobs(app);
  const history = buildFixtureHistory({ count: 1_200, seed: 2, now: new Date() });
  await app.DB.exec(catalogSql(createDb(app.DB), history));
  const { core } = testCore({ DB: app.DB, FILES: {} as R2Bucket }, { now: new Date() });
  await app.DB.exec("DELETE FROM market_day");
  await core.system().ingest.aggregate(today());
});

const partsOf = (page: Page, { insights, jobs }: Messages) => ({
  role: page.getByRole("combobox", { name: insights.role }),
  remote: page.getByRole("button", { name: jobs.remote, exact: true }),
  italy: page.getByRole("button", { name: jobs.italy, exact: true }),
  table: page.getByRole("table", { name: insights.skills }),
  headline: (role: string, scope: keyof Messages["insights"]["where"]) =>
    page.getByText(new RegExp(`^${role}: \\d+ .*${insights.where[scope]}\\.$`)),
});

test("the role and the toggles change the page, and Search has the same toggles", async ({
  page,
  signInAs,
  messages,
  locale,
}) => {
  const { insights } = messages;
  const { role, remote, italy, table, headline } = partsOf(page, messages);
  const frontend = locale?.startsWith("it") ? "Sviluppatore front-end" : "Front-end Developer";
  await signInAs("member");
  await page.goto("/insights");
  await expect(page).toHaveURL("/insights?scope=remote-italy");
  await expect(headline(insights.allRoles, "remote-italy")).toBeVisible();
  await expect(page.getByText(insights.requiredUnknown)).toBeVisible();
  await expect(page.getByRole("link", { name: insights.noTarget })).toHaveAttribute("href", "/cvs");
  await expect(page.getByRole("region", { name: insights.fit })).toHaveCount(0);

  const option = role.getByRole("option", { name: frontend });
  await role.selectOption((await option.getAttribute("value")) ?? "");
  await expect(headline(frontend, "remote-italy")).toBeVisible();
  const rows = table.getByRole("row").filter({ has: page.getByRole("rowheader") });
  await expect(rows.filter({ visible: true })).toHaveCount(15);
  await expect(rows.first()).toContainText("%");
  await page.getByRole("button", { name: /1\d|2\d|3\d|4\d|50/ }).press("Enter");
  expect(await rows.filter({ visible: true }).count()).toBeGreaterThan(15);
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.getByRole("main"));

  await italy.click();
  await expect(page).toHaveURL(/scope=remote$/);
  await expect(headline(frontend, "remote")).toBeVisible();
  await expect(italy).toHaveAttribute("aria-pressed", "false");
  await expect(async () => {
    await page.goto("/jobs");
    await expect(page).toHaveURL(/scope=remote$/, { timeout: 500 });
  }).toPass();
  await expect(remote).toHaveAttribute("aria-pressed", "true");
  await remote.click();
  await expect(async () => {
    await page.goto("/insights");
    await expect(page).toHaveURL(/scope=global$/, { timeout: 500 });
  }).toPass();
});

test("a role with too few jobs says how many, and offers only what has enough", async ({
  page,
  app,
  signInAs,
  messages,
}) => {
  const { insights } = messages;
  const { role, table, headline } = partsOf(page, messages);
  await signInAs("user");
  const world = testCore({ DB: app.DB, FILES: {} as R2Bucket });
  await page.goto(`/insights?role=${await roleId(world, "penetration-tester")}&scope=remote-italy`);
  await expect(page.getByText(insights.tooFew.replace("{n, number}", "0")).first()).toBeVisible();
  await expect(table).toHaveCount(0);
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await expectAccessible(page);
  }
  await expectNothingCutOff(page);
  const links = page.getByRole("main").getByRole("link");
  await expect(links.filter({ hasText: insights.tryScope.global })).toHaveCount(0);
  await links.filter({ hasText: insights.allRoles }).click();
  await expect(headline(insights.allRoles, "remote-italy")).toBeVisible();
  await expect(role).toHaveValue("0");
});

test("what jobs pay shows for both markets, whatever the toggles say and however few jobs there are", async ({
  page,
  app,
  signInAs,
  messages,
}) => {
  const { salary, chart, table } = messages.insights;
  await signInAs("user");
  const panel = page.getByRole("region", { name: salary.title }).first();
  const rowOf = (market: string) => panel.getByRole("row").filter({ hasText: market });
  await page.goto("/insights?role=0&scope=remote-italy");
  await expect(panel.getByRole("listitem")).toHaveCount(2);
  await expect(panel.locator("rect[data-mark=range]").filter({ visible: true })).toHaveCount(2);
  await expectAccessible(page);
  await expectNothingCutOff(page);

  await panel.getByRole("radio", { name: table }).click();
  const inItaly = await rowOf(salary.markets.italy_based).textContent();
  expect(inItaly).toMatch(/\dk/);
  await expect(rowOf(salary.markets.remote_italy)).toContainText("k");
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await page.goto("/insights?role=0&scope=global");
  await panel.getByRole("radio", { name: table }).click();
  await expect(rowOf(salary.markets.italy_based)).toHaveText(inItaly ?? "");
  await panel.getByRole("radio", { name: chart }).click();
  await expect(panel.getByRole("row")).toHaveCount(0);

  // A role with no jobs: the page has nothing else to show.
  const world = testCore({ DB: app.DB, FILES: {} as R2Bucket });
  const role = await roleId(world, "penetration-tester");
  await page.goto(`/insights?role=${role}&scope=remote-italy`);
  const tooFew = messages.insights.tooFew.replace("{n, number}", "0");
  await expect(panel.getByText(tooFew)).toHaveCount(2);
  await expect(panel.getByRole("radio")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 800 });
  await expectAccessible(page);
});

test("it opens on the role of the active CV, shows 10 skills on a phone, and waits for a first day", async ({
  page,
  app,
  signInAs,
  messages,
}) => {
  const { insights, shell } = messages;
  const { role, table } = partsOf(page, messages);
  await signInAs("member");
  const world = testCore({ DB: app.DB, FILES: {} as R2Bucket }, { now: new Date() });
  const target = await roleId(world, "front-end-developer");
  const newest = await app.DB.prepare(
    "SELECT user_id FROM session ORDER BY created_at DESC LIMIT 1",
  ).first<string>("user_id");
  const member = {
    userId: newest ?? "",
    role: "member",
    twoFactorPassed: true,
    signedInAt: new Date(),
  } as const;
  const { cv } = world.core.as(member);
  const id = await makeCv({ ...world, ids: { new: () => crypto.randomUUID() } }, member, {
    skills: ["react", "typescript", "git"],
  });
  expect(await cv.update({ id, targetRoleId: target })).toMatchObject({ ok: true });

  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/more");
  await page.getByRole("link", { name: shell.insights }).click();
  await expect(role).toHaveValue(String(target));
  await expect(role.getByRole("option", { selected: true })).toContainText(insights.target);
  const names = table.getByRole("rowheader").filter({ visible: true });
  await expect(names).toHaveCount(10);
  await expectAccessible(page);

  // The CV's own role: the figure, the gaps and what each skill is to the CV.
  const card = page.getByRole("region", { name: insights.fit });
  const figure = (await card.getByText(/^\d+\s?%$/).textContent()) ?? "";
  await expect(page.getByText(insights.covers.split("<b>")[0] ?? "")).toContainText(figure);
  await expect(card.getByRole("listitem")).toHaveCount(7);
  await page.getByRole("button", { name: /\d\d$/ }).press("Enter");
  await expect(names.filter({ hasText: "TypeScript" })).toContainText(insights.held);
  await expect(names.filter({ hasText: "JavaScript" })).toContainText(insights.missing);
  await expectNothingCutOff(page);
  await expectBigTargets(page.getByRole("main"));
  await role.selectOption("0");
  await expect(card).toHaveCount(0);
  await expect(names.first()).not.toContainText(insights.missing);
  await page.goBack();
  await expect(card).toBeVisible();

  await app.DB.exec("UPDATE market_day SET completed_at = NULL");
  await page.reload();
  await expect(page.getByRole("heading", { name: insights.noneTitle })).toBeVisible();
  await expectAccessible(page);
  await app.DB.exec("UPDATE market_day SET completed_at = 1");
});
