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
    editHistory: main.getByRole("button", { name: applications.editHistory }),
    notSent: page.getByRole("button", { name: applications.notSent }),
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
  const { save, send, dialog, undo, says, queue, rows, strip, editHistory, notSent, menuItem } =
    partsOf(page, messages);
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

  await editHistory.click();
  await notSent.click();
  await expect(says(applications.backInApplyNext)).toBeVisible();
  await expect(page.getByText(applications.notSentYet)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.locator("main"));
  await page.getByRole("main").getByRole("link", { name: messages.shell.applyNext }).click();
  await expect(page).toHaveURL("/apply-next");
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
  const { dialog, panel, strip, editHistory, notSent } = partsOf(page, messages);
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
  await editHistory.click();
  await notSent.click();
  await expect(page.getByText(applications.notSentYet)).toBeVisible();
  const answer = await page.goto(`${applicationUrl}/cv`);
  expect(answer?.status()).toBe(404);
});

test("Undo still works from the application's own page", async ({ page, messages }) => {
  const { applications } = messages;
  const { dialog, panel, undo } = partsOf(page, messages);
  await page.goto(SEARCH);
  await page.locator("a[data-job]").filter({ visible: true, hasText: "Toolmaker" }).click();
  await panel.getByRole("button", { name: applications.markSent }).click();
  await dialog.getByRole("button", { name: applications.markSent }).click();
  await panel.getByRole("link", { name: applications.view }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Toolmaker");
  await undo.click();
  await expect(page.getByText(applications.notSentYet)).toBeVisible();
});

/** A day `days` from now, by the browser's clock. */
const dayFrom = (days: number) => {
  const day = new Date();
  day.setDate(day.getDate() + days);
  const two = (part: number) => String(part).padStart(2, "0");
  return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
};

test("an application moves on, is corrected, and ends", async ({ page, messages }) => {
  const { applications } = messages;
  const { dialog, panel, undo, says, rows, strip, editHistory } = partsOf(page, messages);
  const main = page.getByRole("main");
  const { status } = applications;
  const press = (name: string) => main.getByRole("button", { name, exact: true });
  const moved = (state: string) => says(fill(applications.movedTo, { state }));
  const stops = strip.getByRole("listitem");

  await page.goto(SEARCH);
  await page.locator("a[data-job]").filter({ visible: true, hasText: "Toolmaker" }).click();
  await panel.getByRole("button", { name: applications.markSent }).click();
  await dialog.getByLabel(applications.dateSent).fill(dayFrom(-30));
  await dialog.getByRole("button", { name: applications.markSent }).click();
  await panel.getByRole("link", { name: applications.view }).click();
  const quiet = fill(applications.noReply, { days: "30" });
  await expect(main.getByText(quiet)).toBeVisible();

  // What is planned.
  await press(applications.addNext).click();
  await main.getByLabel(applications.nextDay, { exact: true }).fill(dayFrom(-1));
  await main.getByLabel(applications.nextWhat).fill("Call the workshop");
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await press(applications.save).click();
  await expect(says(applications.nextSaved)).toBeVisible();
  await expect(main.getByText(applications.overdue, { exact: true })).toBeVisible();

  // On to interviews, an offer, and back to interviews: each is one more stop.
  for (const [count, state] of [
    [2, status.interviewing],
    [3, status.offer],
    [4, status.interviewing],
  ] as const) {
    await press(state).click();
    await expect(moved(state)).toBeVisible();
    await expect(stops).toHaveCount(count);
  }
  await expect(stops.last()).toContainText(status.interviewing);
  await expect(press(status.offer), "the likely next one").toBeFocused();
  await expect(main.getByText(quiet)).toBeHidden();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(main);

  // One save takes two away and corrects a day.
  const history = page.getByRole("dialog", { name: applications.editHistory });
  await editHistory.click();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  for (const state of [status.interviewing, status.offer])
    await history
      .getByRole("button", { name: fill(applications.removeLast, { state }), exact: true })
      .click();
  await history.getByLabel(status.interviewing).fill(dayFrom(1));
  await history.getByRole("button", { name: applications.save }).click();
  await expect(history.getByText(applications.futureDay)).toBeVisible();
  await history.getByLabel(status.interviewing).fill(dayFrom(-10));
  await history.getByRole("button", { name: applications.save }).click();
  await expect(says(applications.historySaved)).toBeVisible();
  await expect(stops).toHaveCount(2);
  await expect(stops.last().locator("time")).toHaveAttribute("datetime", dayFrom(-10));

  // It ends. The next step goes, Undo brings it back, and then it ends for good.
  await press(status.rejected).click();
  await expect(moved(status.rejected)).toBeVisible();
  await expect(main.getByText("Call the workshop")).toBeHidden();
  await undo.click();
  await expect(main.getByText("Call the workshop")).toBeVisible();
  await expect(stops).toHaveCount(2);

  const view = (name: string) => main.getByRole("radio", { name: new RegExp(`^${name}`) });
  await page.goto("/applications");
  await expect(view(applications.active)).toContainText("1");
  await expect(rows).toContainText("Call the workshop");
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await view(applications.finished).click();
  await expect(main.getByText(applications.nothingFinished)).toBeVisible();
  await view(applications.active).click();
  await rows.getByRole("link").click();
  await press(status.withdrawn).click();
  await expect(moved(status.withdrawn)).toBeVisible();
  await expect(stops).toHaveCount(3);

  await main.getByRole("link", { name: applications.all }).click();
  await expect(page).toHaveURL("/applications?view=finished");
  await expect(view(applications.finished)).toBeChecked();
  await expect(rows).toContainText(status.withdrawn);
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(main);
  await view(applications.active).click();
  await expect(main.getByText(applications.nothingActive)).toBeVisible();
});

test("an old tab changes nothing, and shows how it stands", async ({ page, context, messages }) => {
  const { applications, errors } = messages;
  const { dialog, panel, says, strip } = partsOf(page, messages);
  await page.goto(SEARCH);
  await page.locator("a[data-job]").filter({ visible: true }).first().click();
  await panel.getByRole("button", { name: applications.markSent }).click();
  await dialog.getByRole("button", { name: applications.markSent }).click();
  await panel.getByRole("link", { name: applications.view }).click();
  await expect(page).toHaveURL(/\/applications\/.+/);
  await expect(strip.getByRole("listitem")).toHaveCount(1);
  const press = (tab: Page, name: string) =>
    tab.getByRole("main").getByRole("button", { name, exact: true }).click();

  const newer = await context.newPage();
  await newer.goto(page.url());
  await press(newer, applications.status.offer);
  await expect(newer.getByRole("main").getByRole("listitem")).toHaveCount(2);

  await press(page, applications.status.rejected);
  await expect(says(errors.changed)).toBeVisible();
  await expect(strip.getByRole("listitem")).toHaveCount(2);
  await expect(strip).toContainText(applications.status.offer);
  await expect(strip).not.toContainText(applications.status.rejected);
});

test("a saved job gets notes, is sent, gets another CV, and is deleted", async ({
  page,
  app,
  messages,
}) => {
  const { applications, applyNext, cvs, shell } = messages;
  const { save, send, dialog, says, queue, strip } = partsOf(page, messages);
  const main = page.getByRole("main");
  const press = (name: string) => main.getByRole("button", { name, exact: true });
  const field = main.getByLabel(applications.notes, { exact: true });
  const stored = () => app.DB.prepare("SELECT notes FROM application").first<string>("notes");
  await makeCv(page, messages, "Workshop CV");
  await page.goto(SEARCH);
  await save("Toolmaker").click();
  await expect(save("Toolmaker")).toBeHidden();

  // Notes from Apply next, on a job that has none yet.
  await page.goto("/apply-next");
  const more = page.getByRole("button", { name: fill(applyNext.more, { title: "Toolmaker" }) });
  await more.click();
  await page.getByRole("menuitem", { name: applyNext.details }).click();
  await expect(main.getByText(applications.notSentYet)).toBeVisible();
  await field.fill("Ask Ada\nabout the workshop");
  // Leaving waits for the save.
  await main.getByRole("link", { name: shell.applyNext }).click();
  await expect(page).toHaveURL("/apply-next");
  expect(await stored()).toBe("Ask Ada\nabout the workshop");

  // Now that it has notes, removing it asks, here and in Search.
  const asks = page.getByRole("alertdialog", { name: applyNext.notesTitle });
  await more.click();
  await page.getByRole("menuitem", { name: applyNext.remove, exact: true }).click();
  await expect(asks).toContainText(applyNext.notesText);
  await expectAccessible(page);
  await asks.getByRole("button", { name: applyNext.cancel }).click();
  await expect(more).toBeFocused();
  await expect(queue).toHaveText(["Toolmaker"]);

  await more.click();
  await page.getByRole("menuitem", { name: applyNext.details }).click();
  await expect(field).toHaveValue("Ask Ada\nabout the workshop");
  await send("Toolmaker").click();
  await dialog.getByRole("button", { name: applications.markSent }).click();
  await expect(strip.getByRole("listitem")).toHaveCount(1);
  await expect(field).toHaveValue("Ask Ada\nabout the workshop");

  // The limit, on the widest and the narrowest page.
  await field.fill("n".repeat(5000));
  await field.press("End");
  await field.pressSequentially("more");
  await expect(field).toHaveValue("n".repeat(5000));
  await expect(main.getByText(cvs.saved.replace("{time}", "").trim())).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(main);

  // Another CV, or none.
  const changing = page.getByRole("dialog", { name: applications.changeCv });
  await press(applications.changeCv).click();
  await expect(changing.locator("option:checked")).toHaveText("Workshop CV");
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await changing.getByRole("combobox").selectOption("");
  await changing.getByRole("button", { name: applications.save }).click();
  await expect(says(applications.cvChanged)).toBeVisible();
  await expect(main.getByText(applications.noCv)).toBeVisible();
  await expect(strip.getByRole("listitem")).toHaveCount(1);

  // And it goes, after it was asked.
  await press(applications.delete).click();
  const deleting = page.getByRole("alertdialog", { name: applications.deleteTitle });
  await expect(deleting).toContainText(applications.deleteTextNoCv);
  await expectAccessible(page);
  await deleting.getByRole("button", { name: applications.delete }).click();
  await expect(says(applications.deleted)).toBeVisible();
  await expect(page).toHaveURL("/applications");
  await expect(main.getByText(applications.emptyTitle)).toBeVisible();
  await page.goto(SEARCH);
  await expect(save("Toolmaker")).toBeVisible();
});

test("a job found elsewhere is added to both lists, corrected, and moves on like any other", async ({
  page,
  messages,
}) => {
  const { applications, applyNext, shell } = messages;
  const { send, dialog: sendDialog, undo, says, rows, menuItem } = partsOf(page, messages);
  const main = page.getByRole("main");
  const add = main.getByRole("button", { name: applications.addJob });
  const dialog = page.getByRole("dialog", { name: applications.addJob });
  const edit = page.getByRole("dialog", { name: applications.editDetails });
  const row = main.locator("ol [data-saved]");

  await page.goto("/applications");
  await add.click();
  await dialog.getByLabel(applications.jobTitle).fill("Lighthouse Keeper");
  await dialog.getByRole("button", { name: applications.addSent }).click();
  await expect(dialog.getByLabel(applications.company)).toBeFocused();
  await expect(dialog.getByText(applications.noCompany)).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await dialog.getByLabel(applications.company).fill("Velaria");
  await dialog.getByRole("button", { name: applications.addSent }).click();
  await expect(says(applications.sent)).toBeVisible();
  await expect(rows).toContainText("Lighthouse Keeper");
  await expect(rows).toContainText(applyNext.external);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(main);
  await undo.click();
  await expect(says(applications.backInApplyNext)).toBeVisible();
  await expect(rows).toHaveCount(0);

  await page.goto("/apply-next");
  await expect(row).toHaveCount(1);
  await add.click();
  await dialog.getByLabel(applications.jobTitle).fill("Ropemaker");
  await dialog.getByLabel(applications.company).fill("Orsa");
  await dialog.getByLabel(applications.jobLink).fill("jobs.example/2");
  await dialog.getByRole("button", { name: applications.add, exact: true }).press("Enter");
  await expect(says(applications.added)).toBeVisible();
  await expect(row).toHaveCount(2);
  await expect(row.last()).toContainText("Ropemaker");
  await expect(
    page
      .getByRole("link", { name: `${shell.applyNext}, 2`, exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(main);

  await page.getByRole("button", { name: fill(applyNext.more, { title: "Ropemaker" }) }).click();
  await page.getByRole("menuitem", { name: applications.editDetails }).click();
  await edit.getByLabel(applications.jobTitle).fill("Master Ropemaker");
  await edit.getByRole("button", { name: applications.save }).click();
  await expect(row.last()).toContainText("Master Ropemaker");

  await send("Master Ropemaker").click();
  await sendDialog.getByRole("button", { name: applications.markSent }).click();
  await expect(row).toHaveCount(1);
  await menuItem.click();
  await rows.getByRole("link", { name: "Master Ropemaker" }).click();
  await expect(main.getByRole("link", { name: applications.openPosting })).toHaveAttribute(
    "href",
    "https://jobs.example/2",
  );
  await main.getByRole("button", { name: applications.editDetails }).click();
  await edit.getByLabel(applications.company).fill("Orsa Logistica");
  await edit.getByRole("button", { name: applications.save }).click();
  await expect(main).toContainText("Orsa Logistica");
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(main);
  await main.getByRole("button", { name: applications.status.interviewing, exact: true }).click();
  await expect(
    main.getByRole("list", { name: applications.history }).getByRole("listitem"),
  ).toHaveCount(2);
});
