import type { Page } from "@playwright/test";
import { expectAccessible, expectBigTargets, expectNothingCutOff } from "../checks";
import { fill, makeCv, partsOf } from "../cv-page";
import { expect, test } from "../fixtures";
import { messages as ALL, type Messages } from "../messages";

test.beforeEach(async ({ app, signInAs }) => {
  await app.DB.exec("DELETE FROM cv");
  await signInAs("member");
});

const duplicateOf = (page: Page, { cvs }: Messages) => {
  const dialog = page.getByRole("dialog", { name: cvs.duplicateTitle });
  return {
    dialog,
    open: (name: string) =>
      page
        .getByRole("button", {
          name: new RegExp(`^${cvs.duplicate} ?: ${name.replace(/[()]/g, "\\$&")}$`),
        })
        .filter({ visible: true }),
    name: dialog.getByRole("textbox", { name: cvs.name }),
    italian: dialog.getByRole("radio", { name: cvs.italian }),
    submit: dialog.getByRole("button", { name: cvs.duplicate }),
  };
};

const ENGLISH = {
  basics: {
    ...{ fullName: "Alex Rossi (demo)", headline: "Boat builder", email: "alex@example.com" },
    ...{ phone: null, location: { city: "Torino", country: null }, links: [] },
  },
  summary: "I build boats, and the apps that sail them.",
  experience: [
    {
      ...{ id: "job-01", role: "Lead developer", organisation: "Cantiere Nove (demo)" },
      ...{ location: "Genova", start: "2019-05", end: null, description: null },
      ...{ highlights: ["Kept it afloat"], skillIds: [] },
    },
  ],
  ...{ projects: [], education: [], certifications: [], privacyConsent: false },
};

test("an English CV becomes an Italian one, and both go their own way", async ({
  page,
  messages,
  app,
}) => {
  const { cvs } = messages;
  const { field, saved, active, toast } = partsOf(page, messages);
  const duplicate = duplicateOf(page, messages);
  await makeCv(page, messages, "One");
  await app.DB.prepare("UPDATE cv SET content = ?, language = 'en'")
    .bind(JSON.stringify(ENGLISH))
    .run();
  await page.reload();
  const paper = page.getByRole("group", { name: cvs.page });
  await expect(paper.getByText(`May 2019 – ${ALL.en.cvs.printWords.present}`)).toBeVisible();

  await duplicate.open("One").press("Enter");
  await expect(duplicate.name).toBeFocused();
  await expect(duplicate.name).toHaveValue(`One ${cvs.copySuffix}`);
  await expectAccessible(page);
  await duplicate.name.fill("Due");
  await duplicate.italian.press("Space");
  await duplicate.submit.press("Enter");

  await expect(page.getByRole("heading", { level: 1, name: "Due" })).toBeVisible();
  await expect(toast(fill(cvs.copied, { name: "Due" }))).toBeVisible();
  await expect(paper.getByText(`mag 2019 – ${ALL.it.cvs.printWords.present}`)).toBeVisible();
  await expect(
    paper.getByRole("heading", { name: ALL.it.cvs.printWords.experience }),
  ).toBeVisible();
  await expect(field("summary"), "the text is copied as it is").toHaveValue(ENGLISH.summary);
  const notice = page.getByText(fill(cvs.translateToItalian, { name: "One" }));
  await expect(notice).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "One" })).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.locator("main"));
  await expect(active.locator("option:checked"), "a copy isn't active").toHaveText("One");

  // Settings leave the notice alone. The first words put it away, for good.
  await page.getByText(cvs.settings).click();
  await page.getByRole("combobox", { name: cvs.template }).selectOption({ label: cvs.compact });
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(notice).toBeVisible();
  await field("summary").fill("Costruisco barche.");
  await expect(notice).toBeHidden();
  await page.reload();
  await expect(field("summary")).toHaveValue("Costruisco barche.");
  await expect(notice).toBeHidden();

  await page.getByRole("main").getByRole("link", { name: "One" }).click();
  await expect(field("summary"), "the original keeps its text").toHaveValue(ENGLISH.summary);
});

test("the list shows each CV's page and copies one, without the code for PDFs", async ({
  page,
  messages,
  app,
}) => {
  const { cvs } = messages;
  const { toast, active } = partsOf(page, messages);
  const duplicate = duplicateOf(page, messages);
  await makeCv(page, messages, "One");
  await app.DB.prepare("UPDATE cv SET content = ?").bind(JSON.stringify(ENGLISH)).run();
  const scripts: string[] = [];
  page.on("response", async (response) => {
    if (/\.js$/.test(new URL(response.url()).pathname)) scripts.push(await response.text());
  });
  await page.goto("/cvs", { waitUntil: "networkidle" });
  const main = page.getByRole("main");
  await expect(main.getByText(ENGLISH.summary), "the thumbnail").toBeAttached();
  expect(scripts.length).toBeGreaterThan(3);
  expect(scripts.filter((code) => /pdfjs|PDFDocument|yoga/i.test(code))).toEqual([]);

  await duplicate.open("One").click();
  await duplicate.name.fill("");
  await duplicate.submit.click();
  const name = `One ${cvs.copySuffix}`;
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await page.getByRole("status").getByRole("button", { name: cvs.makeActive }).click();
  await expect(toast(fill(cvs.nowActive, { name }))).toBeVisible();
  await expect(active.locator("option:checked")).toHaveText(name);

  await page.goto("/cvs");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([/^One \(/, /^One(?! \()/]);
  const source = main.getByRole("link", { name: "One", exact: true });
  await expect(source).toHaveCount(2); // its own row, and "Cloned from"
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(main);

  await page.getByRole("button", { name: fill(cvs.delete, { name: "One" }) }).click();
  await page.getByRole("button", { name: cvs.deleteConfirm }).click();
  await expect(source, "the copy stays, without where it came from").toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
});

test("at the cap nothing is copied, and the page says why", async ({
  page,
  messages,
  app,
  signInAs,
}) => {
  const { cvs } = messages;
  await signInAs("user");
  await app.DB.exec("DELETE FROM cv");
  const duplicate = duplicateOf(page, messages);
  for (const name of ["One", "Two", "Three", "Four", "Five"]) await makeCv(page, messages, name);
  const full = page.getByText(fill(cvs.capDemo.replace("{cap, number}", "5"), {}));
  await duplicate.open("Five").click();
  await expect(full).toBeVisible();
  await expect(duplicate.dialog).toBeHidden();
  await page.goto("/cvs");
  await expect(full).toBeHidden();
  await duplicate.open("One").click();
  await expect(full).toBeInViewport();
  await expect(duplicate.dialog).toBeHidden();
  await expectAccessible(page);
  expect(await app.DB.prepare("SELECT count(*) AS n FROM cv").first("n")).toBe(5);
});

test("on a phone a CV is copied and the notice put away", async ({ page, messages, app }) => {
  const { cvs } = messages;
  const duplicate = duplicateOf(page, messages);
  await page.setViewportSize({ width: 390, height: 800 });
  await makeCv(page, messages, "One");
  await app.DB.prepare("UPDATE cv SET content = ?, language = 'en'")
    .bind(JSON.stringify(ENGLISH))
    .run();
  await page.reload();
  await duplicate.open("One").click();
  await duplicate.italian.check();
  await expectAccessible(page);
  await duplicate.submit.click();
  const notice = page.getByText(fill(cvs.translateToItalian, { name: "One" }));
  await expect(notice).toBeVisible();
  await expectAccessible(page);
  await expectBigTargets(page.locator("main"));
  await page.getByRole("note").getByRole("button", { name: cvs.dismiss }).click();
  await expect(notice).toBeHidden();
  await expect(page.getByText(/^(Saved|Salvato alle) \d/)).toBeVisible();
  await page.reload();
  await expect(duplicate.open(`One ${cvs.copySuffix}`)).toBeVisible();
  await expect(notice).toBeHidden();
});
