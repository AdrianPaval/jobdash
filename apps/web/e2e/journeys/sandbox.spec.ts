import { buildFixtureCatalog, catalogSql } from "@jobdash/core/testing";
import { createDb } from "@jobdash/db/client";
import type { Page } from "@playwright/test";
import { expectAccessible, expectBigTargets, expectNothingCutOff, watchCsp } from "../checks";
import { expect, removeJobs, test } from "../fixtures";
import type { Messages } from "../messages";

const PERSONA = "Alex Rossi (demo)";
const CV_NAMES = { en: "Software Engineer · EN (demo)", it: "Software Engineer · IT (demo)" };

const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

/** The page's parts, by what they say. */
const partsOf = (page: Page, { sandbox, shell }: Messages) => ({
  welcome: page.getByRole("region", { name: sandbox.welcomeTitle }),
  missing: page.getByRole("region", { name: sandbox.missingTitle }),
  row: (id: string) => page.locator(`[data-row="${id}"]`).filter({ visible: true }),
  waiting: page
    .getByRole("link", { name: `${shell.applyNext}, 5`, exact: true })
    .filter({ visible: true }),
});

/** The percentages of the first page of Search, from the best down. */
async function percentsOf(page: Page) {
  const rows = page.locator("[data-row]").filter({ visible: true });
  await expect(rows.first()).toBeVisible();
  const texts = await rows.allInnerTexts();
  return texts.flatMap((text) => /(\d+)\s?%/.exec(text)?.[1] ?? []).map(Number);
}

test.beforeEach(async ({ app }) => {
  await app.DB.exec("DELETE FROM user; DELETE FROM rate_limit; DELETE FROM invite_check;");
  await removeJobs(app);
  const catalog = buildFixtureCatalog({ count: 120, seed: 1, now: new Date() });
  await app.DB.exec(catalogSql(createDb(app.DB), catalog));
});

test("a guest's first visit: scored jobs and a welcome note, which stays away once dismissed", async ({
  page,
  browser,
  baseURL,
  messages: t,
  signInAs,
  locale,
}) => {
  test.slow(); // it checks two pages in both themes and at every width
  await signInAs("admin");
  await page.goto("/admin/invites");
  const lang = locale?.startsWith("it") ? "it" : "en";
  await page.getByRole("combobox", { name: t.invites.language }).selectOption(lang);
  await page.getByRole("button", { name: t.invites.create }).click();
  const link = (await page.locator("code").first().textContent()) ?? "";

  const context = await browser.newContext({
    ...(locale && { locale }),
    ...(baseURL && { baseURL }),
  });
  const violations = await watchCsp(context);
  const guest = await context.newPage();
  await guest.goto(link);
  await guest.getByLabel(t.signIn.email).fill("ada@example.com");
  await guest.getByLabel(t.signIn.password, { exact: true }).fill("correct-horse-battery");
  await guest.getByRole("button", { name: t.signIn.createAccount }).click();
  await expect(guest).toHaveURL(/\/jobs\?scope=/);

  const { welcome, waiting } = partsOf(guest, t);
  await expect(welcome).toContainText(PERSONA);
  await expect(welcome, "these jobs are made up").toContainText(t.sandbox.welcomeSamples);
  await expect(guest.getByText(t.shell.demoData).filter({ visible: true })).toBeVisible();
  await expect(waiting).toBeVisible();
  const percents = await percentsOf(guest);
  expect(percents[0]).toBeGreaterThan(0);
  expect(percents).toEqual(percents.toSorted((a, b) => b - a));
  await expectAccessible(guest);
  await expectNothingCutOff(guest);
  await expectBigTargets(welcome);

  await welcome.getByRole("button", { name: t.sandbox.dismiss }).press("Enter");
  await expect(welcome).toBeHidden();
  await expect(guest.locator("#content")).toBeFocused();
  await guest.reload();
  await expect(waiting).toBeVisible();
  const active = guest.getByRole("combobox", { name: t.shell.activeCv }).filter({ visible: true });
  await expect(active.locator("option:checked"), "the invite's language").toHaveText(
    CV_NAMES[lang],
  );
  await expect(welcome).toBeHidden();

  // A job hunt is under way already.
  await guest.goto("/applications");
  const sent = guest.locator("[data-application]");
  await expect(sent).toHaveCount(3);
  await expect(sent.first()).toContainText("Rotta Comune (demo)");
  await expect(sent.first()).toContainText(t.applications.overdue);
  await expectAccessible(guest);
  await expectNothingCutOff(guest);
  expect(violations).toEqual([]);

  await page.goto("/admin/users");
  const entry = page.locator("main").getByRole("listitem").filter({ hasText: "ada@example.com" });
  await expect(entry).toContainText(t.users.deletesOn.replace("{date}", ""));
  await context.close();
});

test("a guest changes the demo CV, sees the match change, and resets the sandbox", async ({
  page,
  messages: t,
  signInAs,
  locale,
}) => {
  test.slow();
  const CV_NAME = CV_NAMES[locale?.startsWith("it") ? "it" : "en"];
  // Signed in without the sign-up, so as if the demo data had failed to arrive.
  await signInAs("user");
  const { missing, welcome, waiting } = partsOf(page, t);
  await page.goto("/jobs");
  await expect(missing).toBeVisible();
  await expectAccessible(page);
  await missing.getByRole("button", { name: t.sandbox.load }).click();
  await expect(welcome).toBeVisible();
  await expect(missing).toBeHidden();
  await expect(waiting).toBeVisible();
  const [before = 0] = await percentsOf(page);
  // The best job, and a skill of the persona's that it asks for.
  const best = page.locator("[data-row]").filter({ visible: true }).first();
  const job = partsOf(page, t).row((await best.getAttribute("data-row")) ?? "");
  const held = job.getByRole("listitem").filter({ hasText: `, ${t.jobs.held}` });
  const skill = ((await held.first().textContent()) ?? "").replace(`, ${t.jobs.held}`, "").trim();
  const chip = job.getByRole("listitem").filter({ hasText: `${skill}, ` });

  await page.goto("/cvs");
  await page.getByRole("heading").getByRole("link", { name: CV_NAME }).click();
  const saved = page.getByText(new RegExp(`^${fill(t.cvs.saved, { time: "\\d\\d:\\d\\d" })}$`));
  const remove = page.getByRole("button", { name: fill(t.cvs.remove, { skill }), exact: true });
  await remove.click();
  await expect(remove).toBeHidden();
  await expect(saved).toBeVisible();
  await page.goto("/jobs");
  await expect(chip).toHaveText(`${skill}, ${t.jobs.missing}`);
  expect(Number(/(\d+)\s?%/.exec(await job.innerText())?.[1])).toBeLessThan(before);

  await page.getByRole("link", { name: t.shell.account }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL("/account");
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.locator("main"));
  await page.getByRole("button", { name: t.sandbox.reset }).click();
  const dialog = page.getByRole("alertdialog", { name: t.sandbox.resetTitle });
  await expect(dialog.getByRole("button", { name: t.sandbox.cancel })).toBeFocused();
  await expectAccessible(page);
  await dialog.getByRole("button", { name: t.sandbox.resetConfirm }).click();
  await expect(page.getByRole("status").getByText(t.sandbox.loaded)).toBeVisible();
  await page.goto("/jobs");
  await expect(chip).toHaveText(`${skill}, ${t.jobs.held}`);
  expect((await percentsOf(page))[0]).toBe(before);
  await page.goto("/cvs");
  await page.getByRole("heading").getByRole("link", { name: CV_NAME }).click();
  await expect(remove).toBeVisible();
  const paper = page.getByRole("group", { name: t.cvs.page });
  await expect(paper.getByRole("textbox", { name: t.cvs.text.fullName })).toHaveValue(PERSONA);
  await expect(page.getByText(/^(Text copied|Testo copiato)/), "it is translated").toBeHidden();
  await expectAccessible(page);
});
