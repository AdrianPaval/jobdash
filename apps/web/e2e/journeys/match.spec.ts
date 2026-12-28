import { buildFixtureCatalog, catalogSql } from "@jobdash/core/testing";
import { createDb } from "@jobdash/db/client";
import type { Page } from "@playwright/test";
import { expectAccessible, expectBigTargets, expectNothingCutOff } from "../checks";
import { expect, removeJobs, test } from "../fixtures";
import type { Messages } from "../messages";

/** The newest first. The second is ADR 0020's worked example. */
const JOBS = [
  { title: "Beekeeper", skills: ["git", "docker"] },
  {
    title: "Toolmaker",
    skills: ["typescript", "react", "postgresql", "agile", "english", "teamwork"],
  },
  { title: "Analyst", skills: ["python", "sql", "react"] },
];

function catalogUntilNow() {
  const now = new Date();
  return buildFixtureCatalog({ count: JOBS.length, seed: 1, now }).map((row, index) => {
    const { title = "", skills = [] } = JOBS[index] ?? {};
    const postedAt = new Date(now.getTime() - (index + 1) * 60 * 60 * 1000);
    const count = {
      skillCount: skills.length,
      skillWeightTotal: index === 1 ? 4.75 : skills.length,
    };
    return {
      ...row,
      skills,
      job: { ...row.job, ...count, postedAt },
      posting: { ...row.posting, title, postedAt },
      otherPosting: null,
    };
  });
}

/** The table and the phone's list each have a row per job. Only one of them shows. */
const partsOf = (page: Page, { jobs }: Messages) => ({
  openers: page.locator("a[data-job]").filter({ visible: true }),
  row: (title: string) =>
    page.locator("[data-row]").filter({ visible: true }).filter({ hasText: title }),
  panel: page.getByRole("complementary", { name: jobs.detail }),
  matchHead: page.getByRole("columnheader", { name: jobs.match }),
});

test.beforeEach(async ({ app, signInAs }) => {
  await app.DB.exec("DELETE FROM cv");
  await removeJobs(app);
  await app.DB.exec(catalogSql(createDb(app.DB), catalogUntilNow()));
  await signInAs("member");
});

test("the skills a member adds reach Search, and a changed one counts on the next load", async ({
  page,
  messages,
  locale,
}) => {
  const { jobs, cvs } = messages;
  const { openers, row, panel, matchHead } = partsOf(page, messages);
  const picker = page.getByRole("combobox", { name: cvs.picker.label });
  const saved = page.getByText(new RegExp(`^${cvs.saved.replace("{time}", "\\d\\d:\\d\\d")}$`));
  const percent = (value: number) => jobs.percent.replace("{percent, number}", String(value));
  const english = locale?.startsWith("it") ? "Inglese" : "English";

  // Without a CV: newest first, nothing is missing, and the order by match says why it is off.
  await page.goto("/jobs?scope=global");
  await expect(openers).toHaveText(["Beekeeper", "Toolmaker", "Analyst"]);
  await expect(row("Toolmaker")).toContainText(jobs.noCv.none);
  await expect(row("Toolmaker")).not.toContainText(jobs.missing);
  const off = matchHead.getByRole("button");
  await expect(off).toHaveAttribute("aria-disabled", "true");
  await off.focus();
  await expect(page.getByRole("tooltip")).toHaveText(jobs.noCv.none);
  await expectAccessible(page);
  await openers.nth(1).click();
  await expect(panel.getByRole("link", { name: jobs.noCvDetail.none })).toBeVisible();
  await expectAccessible(page);

  await panel.getByRole("link", { name: jobs.noCvDetail.none }).click();
  await page.getByRole("dialog").getByRole("button", { name: cvs.create }).click();
  await expect(picker).toBeFocused();
  for (const skill of ["typescript", "react", english]) {
    await page.keyboard.type(skill);
    await page.keyboard.press("Enter");
  }
  await expect(saved).toBeVisible();

  // The best first, and what can't be scored last. The address names no order: it is the member's own.
  await page.goto("/jobs?scope=global");
  await expect(openers).toHaveText(["Toolmaker", "Analyst", "Beekeeper"]);
  await expect(matchHead).toHaveAttribute("aria-sort", "descending");
  await expect(row("Toolmaker")).toContainText(percent(53));
  await expect(row("Analyst")).toContainText(percent(33));
  await expect(row("Beekeeper")).toContainText(jobs.unknownMatch);
  const chip = (name: string) => row("Toolmaker").getByRole("listitem").filter({ hasText: name });
  await expect(chip("React")).toHaveText(`React, ${jobs.held}`);
  await expect(chip("PostgreSQL")).toHaveText(`PostgreSQL, ${jobs.missing}`);
  await expectAccessible(page);
  await expectNothingCutOff(page);

  await matchHead.getByRole("link").click();
  await expect(page).toHaveURL("/jobs?scope=global&sort=match&dir=asc");
  await expect(openers).toHaveText(["Analyst", "Toolmaker", "Beekeeper"]);

  await openers.nth(1).click();
  await expect(panel).toContainText(percent(53));
  await panel.getByText(jobs.how.title).click();
  await expect(panel.getByText(jobs.how.share)).toBeVisible();
  await expectBigTargets(page.locator("main"));
  await expectAccessible(page);

  await page.goto("/cvs");
  await page.getByRole("main").getByRole("heading", { level: 2 }).getByRole("link").click();
  await page
    .getByRole("button", { name: cvs.remove.replace("{skill}", "TypeScript") })
    .press("Enter");
  await expect(saved).toBeVisible();
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/jobs?scope=global");
  await expect(row("Toolmaker")).toContainText(percent(32));
  await expect(openers, "33% now comes before 32%").toHaveText([
    "Analyst",
    "Toolmaker",
    "Beekeeper",
  ]);
  await expectAccessible(page);
  await expectNothingCutOff(page);
});

test("a member with CVs but none active, or without skills, is told what is missing", async ({
  page,
  app,
  messages,
}) => {
  const { jobs, cvs } = messages;
  const { openers, row } = partsOf(page, messages);
  await page.goto("/cvs?new=1");
  await page.getByRole("dialog").getByRole("button", { name: cvs.create }).click();
  await page.waitForURL(/start=skills/);
  await page.goto("/jobs?scope=global&sort=match");
  await expect(openers).toHaveText(["Beekeeper", "Toolmaker", "Analyst"]);
  await expect(row("Toolmaker")).toContainText(jobs.noCv.empty);
  const add = page.getByRole("main").getByRole("link", { name: jobs.noCv.empty });
  await expect(add).toHaveAttribute("href", /^\/cvs\/.+/);

  await app.DB.exec("UPDATE user_pref SET active_cv_id = NULL");
  await page.reload();
  await expect(page.getByText(jobs.inactive)).toBeVisible();
  await expect(row("Toolmaker")).toContainText(jobs.noCv.inactive);
  await expectBigTargets(page.locator("main"));
  await expectAccessible(page);
});
