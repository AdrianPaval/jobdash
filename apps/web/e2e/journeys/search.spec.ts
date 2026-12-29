import { buildFixtureCatalog, catalogSql } from "@jobdash/core/testing";
import { createDb } from "@jobdash/db/client";
import type { Locator, Page } from "@playwright/test";
import { expectAccessible, expectBigTargets, expectNothingCutOff } from "../checks";
import { expect, removeJobs, test } from "../fixtures";
import type { Messages } from "../messages";

const QUALITY = "Responsabile qualità dell’app";

/** 40 fictional jobs up to now. The first is remote, open to Italy and has accents in its title. */
function catalogUntilNow() {
  const [first, ...others] = buildFixtureCatalog({ count: 40, seed: 1, now: new Date() });
  if (!first) throw new Error("The catalog is empty");
  // A job takes what it shows from its posting.
  const posting = {
    ...first.posting,
    title: QUALITY,
    workMode: "remote" as const,
    eligibleCountries: "[]",
    locationText: "Anywhere",
    city: null,
    country: null,
  };
  return [{ ...first, posting, otherPosting: null }, ...others];
}

/** The page's parts, by what they say. */
const partsOf = (page: Page, { jobs }: Messages) => ({
  box: page.getByRole("searchbox", { name: jobs.query }),
  remote: page.getByRole("button", { name: jobs.remote, exact: true }),
  italy: page.getByRole("button", { name: jobs.italy, exact: true }),
  /** The links that open a job, in the table or in the phone's list: only one of them shows. */
  openers: page.locator("a[data-job]").filter({ visible: true }),
  panel: page.getByRole("complementary", { name: jobs.detail }),
  sheet: page.getByRole("dialog"),
});

test.beforeEach(async ({ app, signInAs }) => {
  await app.DB.exec("DELETE FROM user_pref");
  await removeJobs(app);
  await app.DB.exec(catalogSql(createDb(app.DB), catalogUntilNow()));
  await signInAs("user");
});

test("a reader finds a job by typing, narrows the list and reads the job, by keyboard only", async ({
  page,
  messages,
}) => {
  const { box, remote, italy, openers, panel } = partsOf(page, messages);
  const press = (key: string) => page.keyboard.press(key);
  await page.goto("/jobs");
  await expect(page).toHaveURL("/jobs?scope=remote-italy");
  await expect(remote).toHaveAttribute("aria-pressed", "true");
  await expect(italy).toHaveAttribute("aria-pressed", "true");

  await expect(async () => {
    await press("/"); // does nothing until the page's scripts have loaded
    await expect(box).toBeFocused({ timeout: 500 });
  }).toPass();
  await page.keyboard.type('"qualita -app');
  await expect(openers).toHaveText([QUALITY]);
  await expect(page).toHaveURL(/[?&]q=%22qualita/);
  await press("ControlOrMeta+a");
  await press("Delete");
  await expect(openers).not.toHaveCount(1);

  await press("Tab");
  await expect(remote).toBeFocused();
  await press("Space");
  await expect(page).toHaveURL("/jobs?scope=italy");
  await expect(remote).toBeFocused();
  await press("Tab");
  await press("Space");
  await expect(page).toHaveURL("/jobs?scope=global");
  await expect(openers).toHaveCount(25);
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    messages.jobs.scopes.global,
  );

  // One Tab stop per list: the first row. The arrows go on from there.
  for (let tabs = 0; tabs < 9; tabs++) {
    await press("Tab");
    if (await openers.first().evaluate((link) => link === document.activeElement)) break;
  }
  await expect(openers.first()).toBeFocused();
  await press("ArrowUp");
  await expect(openers.first()).toBeFocused();
  await press("End");
  await expect(openers.last()).toBeFocused();
  await press("Home");
  await press("ArrowDown");
  await expect(openers.nth(1)).toBeFocused();

  const title = await openers.nth(1).innerText();
  for (const key of ["Enter", "Space"]) {
    await press(key);
    await expect(panel.getByRole("heading", { level: 2 })).toHaveText(title);
    await expect(panel).toBeFocused();
    await expect(page).toHaveURL(/&job=\d+$/);
    await press("Escape");
    await expect(page).toHaveURL("/jobs?scope=global");
    await expect(openers.nth(1)).toBeFocused();
  }

  // The toggles are remembered, not only in the address.
  await page.goto("/jobs");
  await expect(page).toHaveURL("/jobs?scope=global");
});

test("a reader sees what a job asks for, in the language of the page, and finds it by a skill", async ({
  page,
  app,
  messages,
  locale,
}) => {
  const { openers, panel } = partsOf(page, messages);
  const [first] = catalogUntilNow();
  if (!first) throw new Error("The catalog is empty");
  const skills = [
    ...["kubernetes", "aws", "docker", "terraform", "ansible", "linux", "python"],
    ...["microservices", "english", "teamwork"],
  ];
  await app.DB.exec(catalogSql(createDb(app.DB), [{ ...first, skills }]));
  const isItalian = locale?.startsWith("it");
  const chips = (within: Locator) =>
    within
      .getByRole("list", { name: messages.jobs.skills })
      .filter({ visible: true })
      .getByRole("listitem");
  const expected = [
    ...["Ansible", "AWS", "Docker", "Kubernetes", "Linux"],
    isItalian ? "Microservizi" : "Microservices",
    ...["Python", "Terraform"],
  ];

  // The posting's own names don't matter: "k8s" finds Kubernetes.
  await page.goto("/jobs?scope=global&q=k8s+qualita");
  await expect(openers).toHaveText([QUALITY]);
  await expect(chips(page.locator("main"))).toHaveText([...expected, /^\+2/]);
  await expectAccessible(page);
  await expectNothingCutOff(page);

  await openers.first().click();
  await expect(chips(panel)).toHaveText([
    ...expected,
    ...(isItalian ? ["Inglese", "Lavoro di squadra"] : ["English", "Teamwork"]),
  ]);
  await expectAccessible(page);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/jobs?scope=global&q=k8s+qualita");
  await expect(chips(page.locator("main"))).toHaveCount(9);
  await expectAccessible(page);
});

test("a search with a job open can be reloaded and shared, and a script in a job does nothing", async ({
  page,
  messages,
}) => {
  const { box, openers, panel } = partsOf(page, messages);
  await page.goto("/jobs?q=e&scope=global&sort=title&dir=desc");
  const titles = await openers.allInnerTexts();
  await openers.nth(2).click();
  const heading = panel.getByRole("heading", { level: 2 });
  await expect(heading).toHaveText(titles[2] ?? "");
  await expect(openers.nth(2)).toHaveAttribute("aria-current", "true");

  await page.reload();
  await expect(heading).toHaveText(titles[2] ?? "");
  await expect(box).toHaveValue("e");
  expect(await openers.allInnerTexts()).toEqual(titles);

  await expect(panel).toContainText("This job is made up.");
  await expect(panel.locator("script, img, [onerror]")).toHaveCount(0);
  await expect(page).not.toHaveTitle(/hacked/);

  await expectBigTargets(page.locator("main"));
  await expectAccessible(page);
  await expectNothingCutOff(page);
});

for (const width of [820, 390])
  test(`at ${width}px a job opens in a sheet, and closing it goes back to its row`, async ({
    page,
    messages,
  }) => {
    const { openers, sheet } = partsOf(page, messages);
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/jobs?scope=global");
    const opener = openers.nth(3);
    const title = await opener.innerText();
    const close = [
      () => page.keyboard.press("Escape"),
      () => sheet.getByRole("button", { name: messages.jobs.back }).click(),
    ];
    for (const leave of close) {
      await opener.press("Enter");
      await expect(sheet.getByRole("heading", { level: 2 })).toHaveText(title);
      await leave();
      await expect(sheet).toBeHidden();
      await expect(opener).toBeFocused();
      await expect(page).toHaveURL("/jobs?scope=global");
    }
    await expectBigTargets(page.locator("main"));
    await expectAccessible(page);
    await opener.press("Enter");
    await expect(sheet).toBeVisible();
    await expectBigTargets(sheet);
    await expectAccessible(page);
    const slides = () => sheet.evaluate((element) => getComputedStyle(element).animationName);
    expect(await slides()).toBe("sheet-slide");
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await slides(), "with reduced motion").toBe("none");
    await page.goBack();
    await expect(sheet, "the phone's own Back closes it too").toBeHidden();
    await expect(opener).toBeFocused();
  });

test("the browser's Back closes a job beside the list and goes back to its row", async ({
  page,
  messages,
}) => {
  const { openers, panel } = partsOf(page, messages);
  await page.goto("/jobs?scope=global");
  await openers.nth(3).press("Enter");
  await expect(panel).toBeFocused();
  await page.goBack();
  await expect(panel).toContainText(messages.jobs.pickOne);
  await expect(openers.nth(3)).toBeFocused();
});

test.describe("while the server is slow", () => {
  /** Answers every search a second late. */
  const slowDown = (page: Page) =>
    page.route(
      (url) => url.pathname === "/jobs",
      async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        await route.continue().catch(() => undefined); // the page may have given up on it
      },
    );
  /** The next request for a search with this in its address. */
  const asks = (page: Page, part: string) =>
    page.waitForRequest((request) => new URL(request.url()).search.includes(part));

  test("the list is of what the box says, also when it is cleared too soon", async ({
    page,
    messages,
  }) => {
    const { box, openers } = partsOf(page, messages);
    await page.goto("/jobs?scope=global", { waitUntil: "networkidle" });
    await slowDown(page);
    const asked = asks(page, "q=qualita");
    await box.pressSequentially("qualita");
    await asked;
    await box.fill("");
    await page.waitForTimeout(3000); // both answers are in by now
    await expect(box).toHaveValue("");
    await expect(page).toHaveURL("/jobs?scope=global");
    await expect(openers).toHaveCount(25);
  });

  for (const when of ["before", "after"] as const)
    test(`a sort pressed ${when} the typed words are asked for keeps them`, async ({
      page,
      messages,
    }) => {
      const { box, openers } = partsOf(page, messages);
      await page.goto("/jobs?scope=global", { waitUntil: "networkidle" });
      await slowDown(page);
      const asked = asks(page, "q=qualita");
      await box.pressSequentially("qualita");
      if (when === "after") await asked;
      const byTitle = page.getByRole("columnheader", { name: messages.jobs.title });
      await byTitle.getByRole("link", { name: messages.jobs.title }).click();
      await page.waitForTimeout(3000);
      await expect(page).toHaveURL("/jobs?q=qualita&scope=global&sort=title&dir=asc");
      await expect(box).toHaveValue("qualita");
      await expect(openers).toHaveText([QUALITY]);
    });

  test("letters typed after Back stay", async ({ page, messages }) => {
    const { box, openers, panel } = partsOf(page, messages);
    await page.goto("/jobs?scope=global", { waitUntil: "networkidle" });
    await openers.first().click();
    await expect(panel).toBeFocused();
    await page.goBack();
    await expect(panel).toContainText(messages.jobs.pickOne);
    await slowDown(page);
    const asked = asks(page, "q=qua");
    await box.pressSequentially("qua");
    await asked;
    await page.waitForTimeout(850); // so that the answer comes in the pause after the next letters
    await box.pressSequentially("lita");
    await page.waitForTimeout(3000);
    await expect(box).toHaveValue("qualita");
    await expect(page).toHaveURL("/jobs?q=qualita&scope=global");
    await expect(openers).toHaveText([QUALITY]);
  });
});

test("the columns sort both ways, and a sorted search keeps its order on the next page", async ({
  page,
  messages,
}) => {
  const { openers } = partsOf(page, messages);
  await page.goto("/jobs?scope=global");
  const byTitle = page.getByRole("columnheader", { name: messages.jobs.title });
  const sortByTitle = byTitle.getByRole("link", { name: messages.jobs.title });
  await sortByTitle.press("Enter");
  await expect(byTitle).toHaveAttribute("aria-sort", "ascending");
  const first = await openers.allInnerTexts();
  await page.getByRole("link", { name: messages.jobs.next, exact: true }).click();
  await expect(page).toHaveURL("/jobs?scope=global&sort=title&dir=asc&page=2");
  const all = [...first, ...(await openers.allInnerTexts())];
  expect(all).toHaveLength(40);
  const lower = all.map((title) => title.toLowerCase());
  expect(lower).toEqual([...lower].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
  await sortByTitle.press("Enter");
  await expect(byTitle).toHaveAttribute("aria-sort", "descending");

  // On a laptop the company has no column, and on a wide screen it has.
  await page.getByRole("link", { name: messages.jobs.company }).click();
  await expect(page).toHaveURL("/jobs?scope=global&sort=company&dir=asc");
  await expect(page.getByRole("link", { name: messages.jobs.company })).toContainText(
    messages.jobs.ascending,
  );
  await page.setViewportSize({ width: 1680, height: 900 });
  await expect(page.getByRole("columnheader", { name: messages.jobs.company })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  await expect(page.getByRole("link", { name: messages.jobs.company })).toHaveCount(1);
});

test("a search without results, a job that is gone and late data each say so", async ({
  page,
  app,
  messages: { jobs },
}) => {
  await page.goto("/jobs?q=zzz&scope=remote-italy&job=1");
  await expect(page.getByRole("heading", { name: jobs.noneTitle })).toBeVisible();
  await expect(page.getByRole("heading", { name: jobs.goneTitle })).toBeVisible();
  await expect(page.getByText("Jobicy", { exact: false })).toHaveCount(0);
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await page.getByRole("link", { name: jobs.clearQuery }).click();
  await expect(page).toHaveURL("/jobs?scope=remote-italy");
  await expect(page.getByRole("searchbox")).toHaveValue("");

  const twoDaysAndMore = Date.now() - 49 * 60 * 60 * 1000;
  await app.DB.exec(`UPDATE source SET last_ok_run_at = ${twoDaysAndMore} WHERE key = 'jobicy'`);
  await page.goto("/jobs");
  await expect(page.getByText(jobs.stale.replace("{sources}", "Jobicy"))).toBeVisible();
  await expectAccessible(page);

  await app.DB.exec("UPDATE job SET closed_at = 1");
  await page.goto("/jobs");
  await expect(page.getByRole("heading", { name: jobs.emptyTitle })).toBeVisible();
  await app.DB.exec("UPDATE job SET closed_at = NULL");
});
