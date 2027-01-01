import { buildFixtureHistory, catalogSql, roleId, testCore } from "@jobdash/core/testing";
import { createDb } from "@jobdash/db/client";
import type { Locator, Page } from "@playwright/test";
import { expectAccessible, expectBigTargets, expectNothingCutOff } from "../checks";
import { expect, removeJobs, test } from "../fixtures";
import type { Messages } from "../messages";

/** The demo data's year, with enough jobs for software engineers and for frontend developers. */
test.beforeAll(async ({ app }) => {
  await removeJobs(app);
  const now = new Date();
  const history = buildFixtureHistory({ count: 2_400, seed: 2, now });
  await app.DB.exec(catalogSql(createDb(app.DB), history));
  await app.DB.exec("DELETE FROM market_day");
  const { core } = testCore({ DB: app.DB, FILES: {} as R2Bucket }, { now });
  await core.system().ingest.aggregate(now.toISOString().slice(0, 10));
});

const partsOf = (page: Page, { cvs, insights, jobs }: Messages) => {
  const card = page.getByRole("region", { name: cvs.fit.title });
  return {
    card,
    figure: card.getByText(/^\d+\s?%$/),
    gaps: card.getByRole("list", { name: insights.gaps }).getByRole("listitem"),
    picker: page.getByRole("combobox", { name: cvs.picker.label }),
    pickRole: card.getByRole("combobox", { name: cvs.fit.pickRole }),
    remote: card.getByRole("button", { name: jobs.remote, exact: true }),
    italy: card.getByRole("button", { name: jobs.italy, exact: true }),
    remove: (skill: string) =>
      page.getByRole("button", { name: cvs.remove.replace("{skill}", skill), exact: true }),
    saved: page.getByText(new RegExp(`^${cvs.saved.replace("{time}", "\\d\\d:\\d\\d")}$`)),
  };
};
const percentOf = async (figure: Locator) => Number(/\d+/.exec(await figure.innerText())?.[0]);

test("a member picks a role, adds a skill and sees the figure go up, here and on the insights", async ({
  page,
  app,
  signInAs,
  messages,
}) => {
  test.slow();
  const { cvs, insights } = messages;
  const { card, figure, gaps, picker, pickRole, remote, italy, remove, saved } = partsOf(
    page,
    messages,
  );
  const world = testCore({ DB: app.DB, FILES: {} as R2Bucket });
  await app.DB.exec("DELETE FROM cv");
  await signInAs("member");
  await page.goto("/cvs");
  await expect(page.getByText(cvs.turnsOnFit)).toBeVisible();
  await page.getByRole("button", { name: cvs.new }).click();
  const dialog = page.getByRole("dialog", { name: cvs.new });
  await dialog.getByRole("textbox", { name: cvs.name }).fill("One");
  await dialog.getByRole("button", { name: cvs.create }).click();

  await expect(card.getByText(cvs.fit.noRole)).toBeVisible();
  await expectAccessible(page);
  const tooSmall = String(await roleId(world, "penetration-tester"));
  await pickRole.selectOption(tooSmall);
  await expect(card.getByText(insights.tooFew.replace("{n, number}", "0"))).toBeVisible();
  await expectAccessible(page);
  await pickRole.selectOption(String(await roleId(world, "front-end-developer")));
  await expect(figure).toHaveText(/^0\s?%$/);

  await expect(gaps.filter({ hasText: "JavaScript" })).toBeVisible();
  await picker.fill("javascript");
  await expect(page.getByRole("listbox").getByRole("option").first()).toContainText("%");
  await page.keyboard.press("Enter");
  await expect(figure).not.toHaveText(/^0\s?%$/);
  const withJavaScript = await percentOf(figure);
  await expect(gaps.filter({ hasText: "JavaScript" })).toHaveCount(0);
  await picker.fill("react");
  await page.keyboard.press("Enter");
  await expect.poll(() => percentOf(figure)).toBeGreaterThan(withJavaScript);
  await expect(saved).toBeVisible();
  const both = await percentOf(figure);
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.getByRole("main"));

  // The same role and scope, so the same figure: on the CV again, in the list and on the insights.
  await page.reload();
  expect(await percentOf(figure), "the server says the same").toBe(both);
  await page.goto("/cvs");
  await expect(
    page.getByText(new RegExp(`${both}\\s?% · ${insights.where["remote-italy"]}`)),
  ).toBeVisible();
  await expectAccessible(page);
  await page.goto("/insights");
  expect(await percentOf(figure)).toBe(both);

  await page.getByRole("link", { name: insights.openCv.replace("{cv}", "One") }).click();
  await remove("JavaScript").click();
  await expect(gaps.filter({ hasText: "JavaScript" })).toBeVisible();
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(gaps.filter({ hasText: "JavaScript" }), "after the next load too").toBeVisible();

  await italy.click();
  await expect(card.getByText(new RegExp(insights.where.remote))).toBeVisible();
  const inRemote = await percentOf(figure);
  await expect(async () => {
    await page.goto("/insights");
    await expect(page).toHaveURL(/scope=remote$/, { timeout: 500 });
  }).toPass();
  expect(await percentOf(figure)).toBe(inRemote);
  await expect(remote).toHaveCount(0); // the page's own toggles are outside the card
});

test("on a tablet and a phone the card is between the settings and the skills", async ({
  page,
  app,
  signInAs,
  messages,
}) => {
  const { cvs } = messages;
  const { card, figure, picker } = partsOf(page, messages);
  await signInAs("user");
  await page.goto("/jobs");
  await page.getByRole("button", { name: messages.sandbox.load }).click();
  await expect(page.getByRole("button", { name: messages.sandbox.load })).toBeHidden();
  const id = await app.DB.prepare("SELECT id FROM cv ORDER BY created_at DESC LIMIT 1").first("id");
  for (const width of [820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/cvs/${String(id)}`);
    if (width === 820) await page.getByRole("button", { name: cvs.details }).click();
    // The guest's own CV: a figure, and real gaps.
    expect(await percentOf(figure)).toBeGreaterThan(20);
    const top = async (part: Locator) => (await part.boundingBox())?.y ?? 0;
    const [settings, fit, skills] = [
      await top(page.getByText(cvs.settings)),
      await top(card),
      await top(picker),
    ];
    expect(settings).toBeLessThan(fit);
    expect(fit).toBeLessThan(skills);
    await expectAccessible(page);
  }
  await expectBigTargets(card);
});
