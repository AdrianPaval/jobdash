import { buildFixtureCatalog, catalogSql } from "@jobdash/core/testing";
import { createDb } from "@jobdash/db/client";
import { expectAccessible, expectNothingCutOff } from "../checks";
import { expect, test } from "../fixtures";

const NOW = new Date("2026-06-15T10:00:00Z");

test("a reader opens the source of a job and applies, by keyboard and on a phone", async ({
  page,
  app,
  signInAs,
  messages,
  locale,
}) => {
  const catalog = buildFixtureCatalog({ count: 40, seed: 1, now: NOW });
  await app.DB.exec(catalogSql(createDb(app.DB), catalog));
  const [newest] = catalog
    .map(({ company, posting }) => ({ company: company.name, ...posting }))
    .sort((a, b) => b.postedAt.getTime() - a.postedAt.getTime() || b.id - a.id);
  if (!newest) throw new Error("The catalog is empty");

  await signInAs("user");
  await page.goto("/jobs?scope=global");
  await expect(page.getByText(messages.shell.demoData)).toBeVisible();

  const row = page.getByRole("row").filter({ has: page.locator(`a[href="${newest.url}"]`) });
  await expect(row).toContainText(newest.title);
  await expect(row).toContainText(newest.company);
  await expect(row.getByRole("time")).toHaveText(
    locale?.startsWith("it") ? /^\d{1,2} (mag|giu) 2026$/ : /^\d{1,2} (May|Jun) 2026$/,
  );
  const source = row.getByRole("link", { name: "Jobicy" });
  await expect(source).toHaveAttribute("href", newest.url);
  const apply = row.getByRole("link", { name: messages.jobs.apply });
  await expect(apply).toHaveAttribute("href", newest.applyUrl);
  await source.focus();
  await page.keyboard.press("Tab");
  const save = messages.applyNext.saveJob.replace("{title}", newest.title);
  await expect(row.getByRole("button", { name: save })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(apply).toBeFocused();

  await expectAccessible(page);
  await expectNothingCutOff(page);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.getByRole("table")).toBeHidden();
  const item = page.getByRole("listitem").filter({ has: page.locator(`a[href="${newest.url}"]`) });
  await expect(item.getByRole("link", { name: messages.jobs.apply })).toBeVisible();
  await expectAccessible(page);
});

test("a reader pages through the jobs, and no address leads to an empty page", async ({
  page,
  app,
  signInAs,
  messages: { jobs },
}) => {
  const catalog = buildFixtureCatalog({ count: 40, seed: 1, now: NOW });
  await app.DB.exec(catalogSql(createDb(app.DB), catalog));
  await signInAs("user");
  const pager = page.getByRole("navigation", { name: jobs.pages });
  const shown = () => page.locator("tbody a[rel~=nofollow]").evaluateAll((all) => all.map(String));

  await page.goto("/jobs?scope=global");
  const first = await shown();
  await expect(pager.getByRole("link", { name: jobs.previous })).toHaveCount(0);
  await pager.getByRole("link", { name: jobs.next }).press("Enter");
  await expect(page).toHaveURL("/jobs?scope=global&page=2");
  await expect(pager.getByRole("link", { name: jobs.previous })).toBeVisible();
  const second = await shown();
  expect(second.length).toBeGreaterThan(0);
  expect(second.filter((link) => first.includes(link))).toEqual([]);
  await expect(pager.getByRole("link", { name: jobs.next })).toHaveCount(0);
  await expectAccessible(page);
  await expectNothingCutOff(page);

  await page.goto("/jobs?scope=global&page=999");
  await expect(page).toHaveURL("/jobs?scope=global&page=2");
  await page.goto("/jobs?scope=global&page=none");
  expect(await shown()).toEqual(first);
});

test("the owner starts a run, and its jobs appear in the list", async ({
  page,
  signInAs,
  messages,
}) => {
  await signInAs("admin");
  await page.goto("/admin");
  await page.getByRole("button", { name: messages.ingest.start }).press("Enter");
  await expect(page.getByRole("main").getByRole("status")).toHaveText(messages.ingest.started);
  // From the recorded fixture: outside production a run never calls the source.
  await expect(async () => {
    await page.goto("/jobs?scope=global");
    await expect(page.getByRole("row", { name: "Foundry Software Keeper" })).toBeVisible({
      timeout: 1_000,
    });
  }).toPass({ timeout: 20_000 });
  await expect(page.getByRole("row", { name: "Harbour Sales Keeper" })).toHaveCount(0);
});
