import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { expectAccessible, expectBigTargets, expectNothingCutOff } from "../checks";
import { fill, makeCv, partsOf } from "../cv-page";
import { expect, test } from "../fixtures";
import type { Messages } from "../messages";

test.beforeEach(async ({ app, signInAs }) => {
  await app.DB.exec("DELETE FROM cv");
  await signInAs("member");
});

const sheetOf = (page: Page, { cvs }: Messages) => {
  const sheet = page.getByRole("dialog", { name: cvs.export.title });
  return {
    sheet,
    open: page.getByRole("button", { name: cvs.export.title }).filter({ visible: true }),
    download: sheet.getByRole("button", { name: cvs.export.download }),
    page: (number: string, count: string) =>
      sheet.getByRole("img", { name: fill(cvs.export.page, { page: number, count }) }),
  };
};

/** Enough jobs for two pages, with accents and long words. */
const duties =
  "Responsabilità dell’interfaccia: città, perché, più. Progettazione e internazionalizzazione di componenti accessibili. ";
const JOBS = [1, 2, 3, 4, 5, 6, 7].map((number) => ({
  id: `job-0${number}`,
  role: `Ruolo ${number}`,
  organisation: "Officina Fittizia (demo)",
  location: "Torino",
  start: `201${number}-04`,
  end: number === 7 ? null : `201${number + 1}-03`,
  description: duties.repeat(3),
  highlights: [duties.trim(), "Risultato di prova."],
  skillIds: [],
}));

async function readPdf(path: string) {
  const task = getDocument({ data: new Uint8Array(await readFile(path)) });
  const pdf = await task.promise;
  let text = "";
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const { items } = await (await pdf.getPage(number)).getTextContent();
    text += items
      .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : ""))
      .join("");
  }
  await task.destroy();
  return { text, pages: pdf.numPages };
}

test("a member checks the PDF of a CV and downloads it, in both templates", async ({
  page,
  messages,
  app,
  locale,
}) => {
  const { cvs } = messages;
  const { printWords } = cvs;
  const { toast, field } = partsOf(page, messages);
  const { sheet, open, download, page: pageOf } = sheetOf(page, messages);
  const language = locale?.startsWith("it") ? "it" : "en";
  await makeCv(page, messages, "One");
  const basics = { fullName: "Nicolò Rossi", headline: null, email: null, phone: null };
  const content = JSON.stringify({
    basics: { ...basics, location: { city: "Torino", country: null }, links: [] },
    ...{ summary: null, experience: JOBS, projects: [], education: [], certifications: [] },
    privacyConsent: true,
  });
  await app.DB.prepare("UPDATE cv SET content = ?, language = ?").bind(content, language).run();
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.reload({ waitUntil: "networkidle" });
  await expect(field("fullName")).toHaveValue("Nicolò Rossi");
  const before = requests.splice(0);

  await open.click();
  await expect(sheet.getByText(cvs.check.contact)).toBeVisible();
  await expect(pageOf("2", "2")).toBeAttached();
  await expect(download, "the question comes first").toBeDisabled();
  await expectAccessible(page);
  await expectBigTargets(sheet);
  await sheet.getByRole("button", { name: cvs.export.fix }).click();
  await expect(sheet).toBeHidden();
  await expect(field("email")).toBeFocused();

  const file = `Nicolo-Rossi-CV-${language.toUpperCase()}.pdf`;
  for (const template of ["letter", "compact"] as const) {
    await open.click();
    if (template === "letter") await sheet.getByRole("button", { name: cvs.export.anyway }).click();
    else await expect(sheet.getByText(cvs.export.once), "it asks once").toBeHidden();
    await expect(pageOf("2", "2")).toBeAttached();
    await expect(sheet.getByText(file, { exact: true })).toBeVisible();
    const downloading = page.waitForEvent("download");
    await download.click();
    const downloaded = await downloading;
    expect(downloaded.suggestedFilename()).toBe(file);
    await expect(toast(fill(cvs.export.downloaded, { file }))).toBeVisible();
    await expect(open).toBeFocused();
    const { text, pages } = await readPdf(await downloaded.path());
    expect(pages).toBe(2);
    const heading = printWords.experience;
    expect(text).toContain(template === "compact" ? heading.toUpperCase() : heading);
    expect(text).toContain("Nicolò Rossi");
    expect(text.indexOf("Ruolo 1")).toBeLessThan(text.indexOf("Ruolo 7"));
    if (template === "compact") break;
    await page.getByText(cvs.settings).click();
    await page.getByRole("combobox", { name: cvs.template }).selectOption({ label: cvs.compact });
  }

  const pdfCode = requests.filter(
    (url) => !before.includes(url) && /\.(js|woff)$/.test(new URL(url).pathname),
  );
  expect(pdfCode.length).toBeGreaterThan(3);
  expect(requests.filter((url) => !/^(blob:)?http:\/\/localhost/.test(url))).toEqual([]);
  requests.length = 0;
  await page.goto("/jobs", { waitUntil: "networkidle" });
  expect(requests.length).toBeGreaterThan(3);
  expect(
    requests.filter((url) => pdfCode.includes(url)),
    "PDF code on the search page",
  ).toEqual([]);
});

test("the PDF opens over the whole screen of a phone, and downloads there too", async ({
  page,
  messages,
}) => {
  const { cvs } = messages;
  const { sheet, open, download, page: pageOf } = sheetOf(page, messages);
  await page.setViewportSize({ width: 390, height: 800 });
  await makeCv(page, messages, "One");
  await open.click();
  await expect(pageOf("1", "1")).toBeAttached();
  expect(await sheet.boundingBox()).toMatchObject({ x: 0, y: 0, width: 390, height: 800 });
  await expect(sheet.getByRole("button", { name: cvs.export.fix })).toBeHidden();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(sheet);
  await sheet.getByRole("button", { name: cvs.export.anyway }).click();
  const downloading = page.waitForEvent("download");
  await download.click();
  expect((await downloading).suggestedFilename()).toMatch(/^One-CV-(EN|IT)\.pdf$/);
  await expect(open).toBeFocused();
});
