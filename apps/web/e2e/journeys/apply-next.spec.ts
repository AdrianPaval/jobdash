import { buildFixtureCatalog, catalogSql } from "@jobdash/core/testing";
import { createDb } from "@jobdash/db/client";
import type { Page } from "@playwright/test";
import { expectAccessible, expectBigTargets, expectNothingCutOff } from "../checks";
import { expect, removeJobs, test } from "../fixtures";
import type { Messages } from "../messages";

/** The newest first. With only React and TypeScript they score 42%, nothing (too few skills) and 33%. */
const JOBS = [
  {
    title: "Toolmaker",
    skills: ["typescript", "react", "postgresql", "agile", "english", "teamwork"],
    weight: 4.75,
  },
  { title: "Beekeeper", skills: ["git", "docker"], weight: 2 },
  { title: "Analyst", skills: ["python", "sql", "react"], weight: 3 },
];

function catalogUntilNow() {
  const now = new Date();
  return buildFixtureCatalog({ count: JOBS.length, seed: 1, now }).map((row, index) => {
    const { title = "", skills = [], weight = 0 } = JOBS[index] ?? {};
    const postedAt = new Date(now.getTime() - (index + 1) * 60 * 60 * 1000);
    return {
      ...row,
      skills,
      job: { ...row.job, skillCount: skills.length, skillWeightTotal: weight, postedAt },
      posting: { ...row.posting, title, postedAt },
      otherPosting: null,
    };
  });
}

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)(?:, number)?\}/g, (_, key: string) => String(values[key] ?? ""));

const partsOf = (page: Page, { applyNext, jobs, shell }: Messages) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true }).filter({ visible: true });
  return {
    button,
    save: (title: string) => button(fill(applyNext.saveJob, { title })),
    /** The postmark in a row of Search, whatever its day. */
    stamp: (title: string, position: number) =>
      page
        .getByRole("button", { name: new RegExp(`${position}\\. .+: ${title}$`) })
        .filter({ visible: true }),
    up: (title: string) => button(fill(applyNext.up, { title })),
    more: (title: string) => button(fill(applyNext.more, { title })),
    titles: page
      .getByRole("main")
      .getByRole("list")
      .first()
      .locator("[data-saved] a[href^='/jobs']"),
    says: (text: string) => page.getByRole("status").getByText(text, { exact: true }),
    /** The rail's item or the phone's tab, by all it is called. */
    waiting: (count: number) =>
      page
        .getByRole("link", {
          name: count ? `${shell.applyNext}, ${count}` : shell.applyNext,
          exact: true,
        })
        .filter({ visible: true }),
    panel: page.getByRole("complementary", { name: jobs.detail }),
  };
};

/** Makes a CV that has React and TypeScript. */
async function makeCv(page: Page, { cvs }: Messages) {
  await page.goto("/cvs?new=1");
  await page.getByRole("dialog").getByRole("button", { name: cvs.create }).click();
  await expect(page.getByRole("combobox", { name: cvs.picker.label })).toBeFocused();
  for (const skill of ["typescript", "react"]) {
    await page.keyboard.type(skill);
    await page.keyboard.press("Enter");
  }
  await expect(
    page.getByText(new RegExp(`^${cvs.saved.replace("{time}", "\\d\\d:\\d\\d")}$`)),
  ).toBeVisible();
}

test.beforeEach(async ({ app, signInAs }) => {
  await app.DB.exec("DELETE FROM cv");
  await removeJobs(app);
  await app.DB.exec(catalogSql(createDb(app.DB), catalogUntilNow()));
  await signInAs("member");
});

test("a member saves jobs, puts them in order by keyboard, and re-sorts them by match", async ({
  page,
  messages,
}) => {
  const { applyNext } = messages;
  const { button, save, stamp, up, more, titles, says, waiting } = partsOf(page, messages);

  // Nothing is saved, and the item says no number.
  await page.goto("/apply-next");
  await expect(page.getByText(applyNext.emptyTitle)).toBeVisible();
  await expect(waiting(0)).toHaveAttribute("aria-current", "page");

  await page.goto("/jobs?scope=global&sort=posted");
  for (const [index, title] of ["Toolmaker", "Beekeeper", "Analyst"].entries()) {
    await save(title).press("Enter");
    await expect(stamp(title, index + 1)).toBeFocused();
    await expect(waiting(index + 1)).toBeVisible();
  }
  await expectAccessible(page);
  await expectBigTargets(page.locator("main"));

  // Without a CV the user's own order still works, and the re-sort says what it needs.
  await waiting(3).click();
  await expect(titles).toHaveText(["Toolmaker", "Beekeeper", "Analyst"]);
  const reason = page.getByRole("main").getByRole("link", { name: applyNext.noCv.none });
  await expect(reason).toHaveAttribute("href", "/cvs?new=1");
  await up("Analyst").press("Enter");
  await expect(says(fill(applyNext.moved, { position: 2, count: 3 }))).toBeAttached();
  await expect(titles).toHaveText(["Toolmaker", "Analyst", "Beekeeper"]);
  await expect(up("Analyst")).toBeFocused();
  await up("Beekeeper").press("Enter");
  await expect(titles).toHaveText(["Toolmaker", "Beekeeper", "Analyst"]);
  await expect(says(fill(applyNext.moved, { position: 2, count: 3 }))).toBeAttached();
  await up("Beekeeper").press("Enter");
  await expect(titles).toHaveText(["Beekeeper", "Toolmaker", "Analyst"]);

  // The best match first, and what has no score last. Undo puts the member's own order back.
  await makeCv(page, messages);
  await page.goto("/apply-next");
  await expect(titles, "the order was kept").toHaveText(["Beekeeper", "Toolmaker", "Analyst"]);
  await button(applyNext.resort).press("Enter");
  await expect(says(applyNext.resorted)).toBeVisible();
  await expect(titles).toHaveText(["Toolmaker", "Analyst", "Beekeeper"]);
  await button(applyNext.undo).press("Enter");
  await expect(says(applyNext.undone)).toBeVisible();
  await expect(titles).toHaveText(["Beekeeper", "Toolmaker", "Analyst"]);
  await expect(button(applyNext.resort)).toBeFocused();

  // A removed job comes back to its place.
  await more("Toolmaker").press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("menuitem", { name: applyNext.remove }).press("Enter");
  await expect(titles).toHaveText(["Beekeeper", "Analyst"]);
  await expect(waiting(2)).toBeVisible();
  await button(applyNext.undo).press("Enter");
  await expect(titles).toHaveText(["Beekeeper", "Toolmaker", "Analyst"]);
  await expect(waiting(3)).toBeVisible();
  await page.reload();
  await expect(titles).toHaveText(["Beekeeper", "Toolmaker", "Analyst"]);
});

test("a job that closes waits apart until it is listed again, and an external one asks before it goes", async ({
  page,
  app,
  messages,
}) => {
  const { applyNext } = messages;
  const { button, save, more, titles, waiting, panel } = partsOf(page, messages);
  await makeCv(page, messages);
  await page.goto("/jobs?scope=global&sort=posted");
  for (const title of ["Toolmaker", "Beekeeper", "Analyst"]) {
    await save(title).click();
    await expect(save(title)).toBeHidden();
  }
  await expect(waiting(3)).toBeVisible();
  await app.DB.prepare(
    `INSERT INTO application (id, user_id, external_title, external_company, external_url, status, sort_order, created_at, updated_at)
     SELECT 'external-one', user_id, 'Lighthouse Engineer', 'Velaria', 'https://jobs.example/1', 'saved', 4, created_at, created_at FROM application LIMIT 1`,
  ).run();
  const toolmaker = `(SELECT job_id FROM application WHERE sort_order = 1)`;
  await app.DB.prepare(`UPDATE job SET closed_at = ? WHERE id = ${toolmaker}`)
    .bind(Date.now())
    .run();

  await page.goto("/apply-next");
  await expect(titles).toHaveText(["Beekeeper", "Analyst"]);
  await expect(waiting(3), "two of ours and the external one").toBeVisible();
  const gone = page.getByRole("region", { name: applyNext.goneTitle });
  await expect(gone).toContainText("Toolmaker");
  await expect(page.getByText(applyNext.external, { exact: true })).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(waiting(3), "the phone's tab").toBeVisible();
  await expectBigTargets(page.locator("main"));
  await expectAccessible(page);
  await page.setViewportSize({ width: 1366, height: 800 });

  await gone.getByRole("link", { name: "Toolmaker", exact: true }).click();
  await expect(panel).toContainText(applyNext.goneSince.replace("{date}", "").trim());
  await expect(panel.getByRole("link", { name: messages.jobs.apply })).toBeHidden();
  await expect(page).toHaveTitle(/./);
  await expectAccessible(page);
  // Removed, a closed job is gone for its user too. The focus stays in the panel, and Undo brings it back.
  await panel.getByRole("button", { name: applyNext.removeFrom }).press("Enter");
  await expect(panel.getByRole("heading", { level: 2 })).toHaveText(messages.jobs.goneTitle);
  await expect(panel).toBeFocused();
  await button(applyNext.undo).press("Enter");
  await expect(panel.getByRole("heading", { level: 2 })).toHaveText("Toolmaker");
  await expect(panel).toBeFocused();

  await app.DB.exec("UPDATE job SET closed_at = NULL");
  await page.goto("/apply-next");
  await expect(titles).toHaveText(["Toolmaker", "Beekeeper", "Analyst"]);
  await expect(waiting(4)).toBeVisible();

  await more("Lighthouse Engineer").click();
  await page.getByRole("menuitem", { name: applyNext.remove }).click();
  const dialog = page.getByRole("alertdialog", { name: applyNext.externalTitle });
  await expect(dialog.getByRole("button", { name: applyNext.cancel })).toBeFocused();
  await expectAccessible(page);
  await page.keyboard.press("Escape");
  await expect(more("Lighthouse Engineer")).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: applyNext.remove }).press("Enter");
  await dialog.getByRole("button", { name: applyNext.externalConfirm }).click();
  await expect(waiting(3)).toBeVisible();
  await expect(page.getByText("Lighthouse Engineer")).toBeHidden();
  await expect(button(applyNext.undo)).toBeHidden();
});

test("the postmark stamps in, but not with reduced motion", async ({ page, messages }) => {
  const { applyNext } = messages;
  const { button, panel } = partsOf(page, messages);
  const stamp = panel.getByRole("img");
  const animation = () =>
    stamp.locator("..").evaluate((element) => getComputedStyle(element).animationName);
  await page.goto("/jobs?scope=global&sort=posted");
  await page.locator("a[data-job]").filter({ visible: true }).first().click();
  await expect(panel.getByRole("button", { name: applyNext.save })).toBeVisible();
  await expect(page).toHaveTitle(/./);
  await expectAccessible(page);
  await panel.getByRole("button", { name: applyNext.save }).click();
  await expect(stamp).toBeVisible();
  expect(await animation()).toBe("stamp-in");
  await expectAccessible(page);

  await panel.getByRole("button", { name: applyNext.removeFrom }).click();
  await expect(stamp).toBeHidden();
  await expect(button(applyNext.undo)).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await panel.getByRole("button", { name: applyNext.save }).click();
  await expect(stamp).toBeVisible();
  expect(await animation(), "with reduced motion").toBe("none");
});

test("in the phone's sheet the message and its Undo can be reached", async ({ page, messages }) => {
  const { applyNext, jobs } = messages;
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/jobs?scope=global&sort=posted");
  await page.locator("a[data-job]").filter({ visible: true }).first().click();
  const sheet = page.getByRole("dialog");
  const undo = sheet.getByRole("button", { name: applyNext.undo });
  const remove = sheet.getByRole("button", { name: applyNext.removeFrom });
  const save = sheet.getByRole("button", { name: applyNext.save });
  await save.click();
  for (const press of [() => undo.click(), () => undo.press("Enter")]) {
    await remove.click();
    await expect(sheet.getByRole("status")).toContainText(applyNext.removed);
    await expect(save).toBeVisible();
    await press();
    await expect(sheet.getByRole("status")).toContainText(applyNext.undone);
    await expect(remove).toBeVisible();
  }
  await expectAccessible(page);
  await expectBigTargets(sheet);
  await sheet.getByRole("button", { name: jobs.back }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("status").getByText(applyNext.undone)).toBeVisible();
});
