import type { Page } from "@playwright/test";
import { expectAccessible, expectBigTargets, expectNothingCutOff } from "../checks";
import { fill, makeCv, partsOf as cvPartsOf } from "../cv-page";
import { expect, test } from "../fixtures";
import type { Messages } from "../messages";
import { readPdf } from "../read-pdf";
import { addThreeJobs } from "../three-jobs";

const SEARCH = "/jobs?scope=global&sort=posted";

const partsOf = (page: Page, { applications, applyNext, jobs, shell }: Messages) => {
  const main = page.getByRole("main");
  return {
    save: (title: string) =>
      page
        .getByRole("button", { name: fill(applyNext.saveJob, { title }), exact: true })
        .filter({ visible: true }),
    send: (title: string) =>
      page.getByRole("button", {
        name: fill(applications.markSentTitled, { title }),
        exact: true,
      }),
    dialog: page.getByRole("dialog", { name: applications.markSent }),
    undo: page.getByRole("button", { name: applications.undo, exact: true }),
    says: (text: string) => page.getByRole("status").getByText(text, { exact: true }),
    /** The titles in Apply next, in order. */
    queue: main.locator("ol [data-saved] a[href^='/jobs']"),
    rows: main.locator("[data-application]"),
    strip: main.getByRole("list", { name: applications.history }),
    notSent: main.getByRole("button", { name: applications.notSent }),
    panel: page.getByRole("complementary", { name: jobs.detail }),
    menuItem: page
      .getByRole("link", { name: shell.applications, exact: true })
      .filter({ visible: true }),
  };
};

test.beforeEach(async ({ app, signInAs }) => {
  await app.DB.exec("DELETE FROM cv");
  await addThreeJobs(app);
  await signInAs("member");
});

test("a saved job is marked as sent, keeps the CV's name, and goes back to its place", async ({
  page,
  messages,
}) => {
  const { applications, applyNext } = messages;
  const { save, send, dialog, undo, says, queue, rows, strip, notSent, menuItem } = partsOf(
    page,
    messages,
  );
  await page.goto("/applications");
  await expect(page.getByText(applications.emptyTitle)).toBeVisible();
  await expect(menuItem).toHaveAttribute("aria-current", "page");
  await expectAccessible(page);
  await expectNothingCutOff(page);

  await makeCv(page, messages, "Workshop CV");
  await page.goto(SEARCH);
  for (const title of ["Toolmaker", "Beekeeper", "Analyst"]) {
    await save(title).click();
    await expect(save(title)).toBeHidden();
  }
  await page.goto("/apply-next");
  await expect(queue).toHaveText(["Toolmaker", "Beekeeper", "Analyst"]);
  await send("Beekeeper").press("Enter");
  await expect(dialog.getByRole("combobox")).toBeFocused();
  await expect(dialog.locator("option:checked")).toHaveText("Workshop CV");
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await dialog.getByRole("button", { name: applications.markSent }).press("Enter");
  await expect(says(applications.sent)).toBeVisible();
  await expect(queue).toHaveText(["Toolmaker", "Analyst"]);
  await expect(page.locator("[data-saved]").nth(1)).toBeFocused();
  await undo.press("Enter");
  await expect(says(applications.backInApplyNext)).toBeVisible();
  await expect(queue).toHaveText(["Toolmaker", "Beekeeper", "Analyst"]);

  await send("Beekeeper").click();
  await dialog.getByRole("button", { name: applications.markSent }).click();
  await expect(queue).toHaveText(["Toolmaker", "Analyst"]);

  await menuItem.click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Beekeeper");
  await expect(rows).toContainText(applications.status.applied);
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.locator("main"));
  await rows.getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Beekeeper");
  await expect(strip.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("main")).toContainText("Workshop CV");
  await expect(page).toHaveTitle(/Beekeeper/);
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.locator("main"));

  await notSent.click();
  await expect(page).toHaveURL("/apply-next");
  await expect(says(applications.backInApplyNext)).toBeVisible();
  await expect(queue).toHaveText(["Toolmaker", "Beekeeper", "Analyst"]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages.shell.applyNext);
  await expect(page.getByText(applyNext.emptyTitle)).toBeHidden();
});

test("a job that was never saved is sent from Search, which then shows its state", async ({
  page,
  app,
  messages,
}) => {
  const { applications, applyNext } = messages;
  const { save, send, dialog, panel, menuItem } = partsOf(page, messages);
  await page.goto(SEARCH);
  await page.locator("a[data-job]").filter({ visible: true, hasText: "Toolmaker" }).click();
  await panel
    .getByRole("button", { name: fill(applications.markSentTitled, { title: "Toolmaker" }) })
    .click();
  await expect(dialog.locator("option:checked"), "without a CV").toHaveText(applications.noCv);
  await dialog.getByRole("button", { name: applications.markSent }).click();
  const view = panel.getByRole("link", { name: applications.view });
  await expect(view).toBeFocused();
  await expect(panel.getByRole("button", { name: applyNext.save })).toBeHidden();
  await expect(send("Toolmaker")).toBeHidden();
  await expect(save("Toolmaker")).toBeHidden();
  const inRow = page
    .getByRole("link", { name: new RegExp(fill(applications.viewTitled, { title: "Toolmaker" })) })
    .filter({ visible: true });
  await expect(inRow).toContainText(applications.status.applied);
  await expectAccessible(page);
  await expectNothingCutOff(page);

  // It closes. Its application stays, with the posting's text.
  await app.DB.prepare("UPDATE job SET closed_at = ? WHERE id = (SELECT job_id FROM application)")
    .bind(Date.now())
    .run();
  await view.click();
  const main = page.getByRole("main");
  await expect(main).toContainText(applyNext.goneSince.replace("{date}", "").trim());
  await expect(main).toContainText(applications.noCv);
  await main.getByText(applications.readPosting).click();
  await expect(main.locator(".description")).toBeVisible();
  await expect(main.getByText(applications.openPosting)).toBeHidden();
  await expectAccessible(page);

  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/more");
  await menuItem.click();
  await expect(page).toHaveURL("/applications");
  await expect(main).toContainText("Toolmaker");
  await expectBigTargets(main);
});

test("nobody sees someone else's application", async ({ page, messages }) => {
  const { applications } = messages;
  const { dialog, panel } = partsOf(page, messages);
  await page.goto(SEARCH);
  await page.locator("a[data-job]").filter({ visible: true }).first().click();
  await panel.getByRole("button", { name: applications.markSent }).click();
  await dialog.getByRole("button", { name: applications.markSent }).click();
  const view = panel.getByRole("link", { name: applications.view });
  const href = (await view.getAttribute("href")) ?? "";
  expect(href).toMatch(/^\/applications\/.+/);
  await page.request.post("/api/test/sign-in", { data: { role: "user" } });
  const answer = await page.goto(href);
  expect(answer?.status()).toBe(404);
});

test("the sent CV can be read and downloaded as it was, whatever happens to the CV", async ({
  page,
  app,
  messages,
  locale,
}) => {
  const { applications, cvs } = messages;
  const { dialog, panel, strip, notSent } = partsOf(page, messages);
  const { field } = cvPartsOf(page, messages);
  const language = locale?.startsWith("it") ? "IT" : "EN";
  await makeCv(page, messages, "Workshop CV");
  const write = async (name: string) => {
    await field("fullName").fill(name);
    await expect
      .poll(() => app.DB.prepare("SELECT content FROM cv").first<string>("content"))
      .toContain(name);
  };
  await write("Ada Demo");
  const cvUrl = page.url();

  await page.goto(SEARCH);
  await page.locator("a[data-job]").filter({ visible: true, hasText: "Toolmaker" }).click();
  await panel.getByRole("button", { name: applications.markSent }).click();
  await dialog.getByRole("button", { name: applications.markSent }).click();
  await panel.getByRole("link", { name: applications.view }).click();
  await expect(page).toHaveURL(/\/applications\/.+/);
  await expect(strip).toBeVisible();
  const applicationUrl = page.url();

  await page.goto(cvUrl);
  await write("Zoe Changed");
  await page.goto(applicationUrl);
  const main = page.getByRole("main");
  await main.getByRole("link", { name: applications.viewCv }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(applications.sentCv);
  const sheet = main.getByRole("group", { name: applications.sentCv });
  await expect(sheet).toContainText("Ada Demo");
  await expect(main).not.toContainText("Zoe Changed");
  await expect(
    main.getByRole("link", { name: fill(applications.openCurrent, { name: "Workshop CV" }) }),
  ).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(main);

  const downloading = page.waitForEvent("download");
  await main.getByRole("button", { name: cvs.export.download }).click();
  const downloaded = await downloading;
  expect(downloaded.suggestedFilename()).toBe(`Ada-Demo-CV-${language}.pdf`);
  expect((await readPdf(await downloaded.path())).text).toContain("Ada Demo");

  await app.DB.exec("DELETE FROM cv");
  await page.reload();
  await expect(main).toContainText(applications.originalGone);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(main.getByRole("group", { name: cvs.reading })).toContainText("Ada Demo");
  await expectAccessible(page);
  await expectBigTargets(main);

  await main.getByRole("link", { name: applications.backToApplication }).click();
  await notSent.click();
  await expect(page).toHaveURL("/apply-next");
  const answer = await page.goto(`${applicationUrl}/cv`);
  expect(answer?.status()).toBe(404);
});

test("Undo still works from the application's own page", async ({ page, messages }) => {
  const { applications } = messages;
  const { dialog, panel, undo, queue } = partsOf(page, messages);
  await page.goto(SEARCH);
  await page.locator("a[data-job]").filter({ visible: true, hasText: "Toolmaker" }).click();
  await panel.getByRole("button", { name: applications.markSent }).click();
  await dialog.getByRole("button", { name: applications.markSent }).click();
  await panel.getByRole("link", { name: applications.view }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Toolmaker");
  await undo.click();
  await expect(page).toHaveURL("/apply-next");
  await expect(queue).toHaveText(["Toolmaker"]);
});
