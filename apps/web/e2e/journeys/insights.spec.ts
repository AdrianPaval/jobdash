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
  await expect(page.getByText(insights.tooFew.replace("{n, number}", "0"))).toBeVisible();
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
  const id = await makeCv({ ...world, ids: { new: () => crypto.randomUUID() } }, member);
  expect(await cv.update({ id, targetRoleId: target })).toMatchObject({ ok: true });

  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/more");
  await page.getByRole("link", { name: shell.insights }).click();
  await expect(role).toHaveValue(String(target));
  await expect(role.getByRole("option", { selected: true })).toContainText(insights.target);
  await expect(table.getByRole("rowheader").filter({ visible: true })).toHaveCount(10);
  await expectAccessible(page);

  await app.DB.exec("UPDATE market_day SET completed_at = NULL");
  await page.reload();
  await expect(page.getByRole("heading", { name: insights.noneTitle })).toBeVisible();
  await expectAccessible(page);
  await app.DB.exec("UPDATE market_day SET completed_at = 1");
});
