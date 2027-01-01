import type { Page } from "@playwright/test";
import { expectAccessible, expectBigTargets, expectNothingCutOff } from "../checks";
import { expect, test } from "../fixtures";
import type { Messages } from "../messages";

const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

/** The page's parts, by what they say. */
const partsOf = (page: Page, { cvs, shell }: Messages) => ({
  newCv: page.getByRole("button", { name: cvs.new }),
  dialog: page.getByRole("dialog", { name: cvs.new }),
  picker: page.getByRole("combobox", { name: cvs.picker.label }),
  years: (skill: string) => page.getByRole("textbox", { name: fill(cvs.years, { skill }) }),
  remove: (skill: string) => page.getByRole("button", { name: fill(cvs.remove, { skill }) }),
  field: (name: keyof typeof cvs.text) =>
    page.getByRole("textbox", { name: cvs.text[name], exact: true }),
  details: page.getByRole("button", { name: cvs.details }),
  saved: page.getByText(new RegExp(`^${fill(cvs.saved, { time: "\\d\\d:\\d\\d" })}$`)),
  /** The rail, the page's header and the phone's bar have one each. Only one shows. */
  active: page.getByRole("combobox", { name: shell.activeCv }).filter({ visible: true }),
  toast: (text: string) => page.getByRole("status").getByText(text, { exact: true }),
});

/** Makes a CV the short way. */
async function makeCv(page: Page, messages: Messages, name: string) {
  const { newCv, dialog, picker } = partsOf(page, messages);
  await page.goto("/cvs");
  await newCv.click();
  await dialog.getByRole("textbox", { name: messages.cvs.name }).fill(name);
  await dialog.getByRole("button", { name: messages.cvs.create }).click();
  await expect(picker).toBeFocused();
}

test.beforeEach(async ({ app, signInAs }) => {
  await app.DB.exec("DELETE FROM cv");
  await signInAs("member");
});

test("a member writes down their skills, by keyboard only", async ({ page, messages, locale }) => {
  const { cvs, shell } = messages;
  const { dialog, picker, years, remove, saved, active, toast } = partsOf(page, messages);
  const press = (key: string) => page.keyboard.press(key);
  const isItalian = locale?.startsWith("it");
  const english = isItalian ? "Inglese" : "English";
  const role = isItalian ? "Sviluppatore front-end" : "Front-end Developer";

  await page.goto("/cvs");
  await expect(page.getByRole("heading", { name: cvs.emptyTitle })).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);

  await page.getByRole("link", { name: shell.noCv }).filter({ visible: true }).press("Enter");
  await expect(dialog.getByRole("textbox", { name: cvs.name })).toBeFocused();
  await expectAccessible(page);
  await press("Tab");
  await expect(dialog.getByRole("radio", { checked: true })).toBeFocused();
  await press("Tab");
  await page.keyboard.type(role); // the browser's own select finds it
  await press("Tab");
  await press("Tab");
  await press("Enter");

  const name = `${role} · ${isItalian ? "IT" : "EN"}`;
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(toast(fill(cvs.nowActive, { name }))).toBeVisible();
  await expect(active.locator("option:checked")).toHaveText(name);
  await expect(picker).toBeFocused();
  for (const [typed, found] of [
    ["react", "React"],
    ["k8s", "Kubernetes"],
  ] as const) {
    await page.keyboard.type(typed);
    await press("Enter");
    await expect(years(found)).toBeVisible();
    await expect(picker).toBeFocused();
  }
  await page.keyboard.type("inglese");
  await press("Enter");
  const level = page.getByRole("combobox", { name: fill(cvs.level, { skill: english }) });
  await level.selectOption({ label: cvs.native });
  await years("React").fill("4");
  await expect(saved).toBeVisible();
  await remove("Kubernetes").press("Enter");
  await expect(remove("React")).toBeFocused();
  await expect(years("Kubernetes")).toBeHidden();
  await expect(saved).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.locator("main"));

  await page.setViewportSize({ width: 1024, height: 800 });
  const { fits, inside } = await level.evaluate((select) => ({
    fits: select.scrollWidth <= select.clientWidth + 1,
    inside:
      select.getBoundingClientRect().right <=
      (select.closest("section")?.getBoundingClientRect().right ?? 0),
  }));
  expect({ fits, inside }, "the level at 1024px").toEqual({ fits: true, inside: true });

  // Nothing waits for a pause when the page is left, and nothing is lost.
  await years("React").fill("12");
  await page.getByRole("link", { name: cvs.all }).press("Enter");
  await expect(page).toHaveURL("/cvs");
  await page.getByRole("link", { name }).press("Enter");
  await expect(years("React")).toHaveValue("12");
  await expect(level).toHaveValue("native");
});

test("a member writes on the page, and finds it again", async ({ page, messages }) => {
  const { cvs } = messages;
  const { field, saved, details, picker, years } = partsOf(page, messages);
  await makeCv(page, messages, "One");
  const long = "Costruisco applicazioni web accessibili, dal database all'interfaccia. ".repeat(12);
  const typed = {
    fullName: "Alex Rossi (demo)",
    headline: "Builds boats, and the apps that sail them",
    email: "alex@example.com",
    phone: "+39 000 000 0000",
    city: "Torino",
    summary: `${long.trim()}\nSecond line.`,
  };
  const names = ["fullName", "headline", "email", "phone", "city", "summary"] as const;
  const addLink = page.getByRole("button", { name: cvs.link.add });
  await expect(field("headline"), "it is there from the start").toHaveValue("");
  await field("fullName").focus();
  await page.setViewportSize({ width: 820, height: 1000 });
  await expect(details).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(picker).toBeVisible();
  await expect(field("fullName"), "a turned tablet leaves the focus alone").toBeFocused();
  for (const name of names) {
    await expect(field(name), "Tab follows the page").toBeFocused();
    await field(name).fill(typed[name]);
    await page.keyboard.press("Tab");
    if (name !== "city") continue;
    await expect(addLink, "the links end the contact line").toBeFocused();
    await page.keyboard.press("Tab");
  }
  await expect(saved).toBeVisible();
  await page.reload();
  for (const name of names) await expect(field(name)).toHaveValue(typed[name]);

  for (const width of [1680, 1366, 1100, 820]) {
    await page.setViewportSize({ width, height: 800 });
    for (const name of names) {
      const box = await field(name).evaluate((area) => ({
        height: area.clientHeight,
        hidden: area.scrollHeight - area.clientHeight,
      }));
      expect(box.height, `${name} at ${width}px`).toBeGreaterThanOrEqual(24);
      expect(box.hidden, `${name} shows all its text at ${width}px`).toBeLessThanOrEqual(1);
    }
  }
  await expectAccessible(page);
  await expectNothingCutOff(page);

  // On a tablet the details open over the page, and keep what is typed in either.
  await page.setViewportSize({ width: 820, height: 1000 });
  await expect(picker, "it opens only when asked").toBeHidden();
  await details.click();
  const sheet = page.getByRole("dialog", { name: cvs.details });
  await picker.fill("react");
  await picker.press("Enter");
  await expect(years("React")).toBeVisible();
  await expectAccessible(page);
  await sheet.getByRole("button", { name: cvs.closeDetails }).click();
  await expect(details).toBeFocused();
  await expect(page.getByRole("group", { name: cvs.page }).getByText("React")).toBeVisible();
  await expect(field("city")).toHaveValue("Torino");

  await page.setViewportSize({ width: 390, height: 800 });
  await expect(field("city")).toBeHidden();
  await expect(page.getByText(cvs.phoneNote)).toBeVisible();
  await expect(years("React")).toBeVisible();
  const reading = page.getByRole("group", { name: cvs.reading });
  for (const name of ["fullName", "headline", "city"] as const)
    await expect(reading.getByText(typed[name])).toBeVisible();
  await expect(reading.getByText("Second line.")).toBeVisible();
  await expect(reading.getByRole("textbox")).toHaveCount(0);
  const sizes = await reading
    .locator("p, li, h2")
    .evaluateAll((all) => all.map((one) => parseFloat(getComputedStyle(one).fontSize)));
  expect(Math.min(...sizes), "big enough to read").toBeGreaterThanOrEqual(14);
  await expectBigTargets(page.locator("main"));
  await page.getByRole("link", { name: cvs.toDetails }).click();
  await expect(page.getByText(cvs.settings)).toBeInViewport();
});

test("a member writes down where they worked, and finds it again", async ({ page, messages }) => {
  const { cvs } = messages;
  const { saved } = partsOf(page, messages);
  const { entry } = cvs;
  const job = cvs.section.experience;
  await makeCv(page, messages, "One");
  const box = (name: string) => page.getByRole("textbox", { name, exact: true });
  const add = page.getByRole("button", { name: job.add });
  const entries = page.locator("[data-entry]");
  const long = "Ho progettato e pubblicato un'interfaccia accessibile per la logistica. ".repeat(4);
  for (const [role, start, end] of [
    ["Junior developer", "2017", "2019-03"],
    ["Lead developer", "04/2019", null],
  ] as const) {
    await add.click();
    await expect(box(job.title).last()).toBeFocused();
    await page.keyboard.type(role);
    await page.keyboard.press("Tab");
    await page.keyboard.type("Cantiere Nove (demo)");
    await box(entry.start).fill(start);
    if (end !== null) {
      await page.getByRole("checkbox", { name: job.ongoing }).press("Space");
      await expect(box(entry.end)).toBeFocused();
      await box(entry.end).fill(end);
    }
    await box(entry.location).fill("Genova");
    await box(job.text).last().fill(long.trim());
    await page.getByRole("button", { name: entry.addHighlight }).click();
    await page.keyboard.type("One");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Two");
  }
  await page.getByRole("button", { name: entry.sort }).click();
  await expect(entries.first().getByRole("textbox", { name: job.title })).toHaveValue(
    "Lead developer",
  );
  await expect(saved).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.locator("main"));

  // A press that closes the tray above still lands on what it started on.
  await box(job.title).first().click();
  const lower = entries.nth(1).getByRole("button", { name: /2017/ });
  await lower.click();
  await expect(box(entry.start)).toBeFocused();
  await expect(box(entry.start)).toHaveValue("2017");

  await page.reload();
  await expect(box(job.title)).toHaveCount(2);
  await expect(box(job.title).first()).toHaveValue("Lead developer");
  await expect(entries.nth(1).getByRole("button", { name: /2017 – mar 2019/i })).toBeVisible();
  await expect(entries.first()).toContainText("Genova");
  await expect(entries.first().getByRole("textbox", { name: "2", exact: false })).toHaveValue(
    "Two",
  );

  // Undo still works after the page is left, and shows the job again.
  await box(job.title).first().click();
  await page.getByRole("button", { name: entry.remove, exact: true }).click();
  await expect(box(job.title)).toHaveCount(1);
  await page.getByRole("link", { name: cvs.all }).click();
  await expect(page).toHaveURL("/cvs");
  await page.getByRole("button", { name: entry.undo }).click();
  await expect(page).toHaveURL(/\/cvs\/.+/);
  await expect(box(job.title)).toHaveCount(2);
});

test("a member fills in the rest of the page, and finds it again", async ({
  page,
  messages,
  locale,
}) => {
  const { cvs } = messages;
  const { entry, link, section } = cvs;
  const { saved } = partsOf(page, messages);
  await makeCv(page, messages, "One");
  const paper = page.getByRole("group", { name: cvs.page });
  const box = (name: string) => page.getByRole("textbox", { name, exact: true });
  const add = async (name: "projects" | "education" | "certifications", values: string[]) => {
    await page.getByRole("button", { name: section[name].add }).click();
    await expect(box(section[name].title)).toBeFocused();
    await page.keyboard.type(values[0] ?? "");
    await page.keyboard.press("Tab");
    await page.keyboard.type(values[1] ?? "");
  };
  await page.getByRole("button", { name: link.add }).click();
  await page.keyboard.type("Portfolio");
  await box(link.url).fill("alex.example/portfolio");
  await expectAccessible(page);

  await add("projects", ["Orari delle maree (demo)", "Autore"]);
  await box(entry.start).fill("2020");
  await box(entry.url).fill("https://maree.example/");
  await box(section.projects.text).fill("Mostra quando salpare.");
  await add("education", ["Laurea in Informatica", "Università di Fiordo (demo)"]);
  await box(entry.start).fill("2014");
  await page.getByRole("checkbox", { name: section.education.ongoing }).press("Space");
  await box(entry.end).fill("2018");
  await box(section.education.text).fill("110 e lode");
  await add("certifications", ["Patente nautica", "Scuola del porto (demo)"]);
  await box(entry.issued).fill("2019-05");
  await expect(saved).toBeVisible();
  await paper.getByRole("button", { name: link.edit.replace("{link}", "Portfolio") }).click();
  await expect(box(link.label)).toBeFocused();
  await expect(box(entry.issued), "only one tray is open").toBeHidden();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.locator("main"));

  await page.getByText(cvs.settings).click();
  const privacy = page.getByRole("checkbox", { name: cvs.privacy });
  const isItalian = locale?.startsWith("it") ?? false;
  await expect(privacy, "on from the start for an Italian CV only").toBeChecked({
    checked: isItalian,
  });
  if (!isItalian) await privacy.press("Space");
  await expect(paper.getByText(cvs.printWords.privacy)).toBeVisible();

  // A link waits for the save.
  await page.getByRole("link", { name: cvs.all }).click();
  await expect(page).toHaveURL("/cvs");
  await page.getByRole("link", { name: "One", exact: true }).click();
  const edit = link.edit.replace("{link}", "Portfolio");
  await expect(paper.getByRole("button", { name: edit })).toBeVisible();
  await expect(box(section.projects.title)).toHaveValue("Orari delle maree (demo)");
  await expect(paper.getByText("maree.example", { exact: true })).toBeVisible();
  await expect(box(section.education.text)).toHaveValue("110 e lode");
  await expect(paper.getByRole("button", { name: /2014 – 2018/ })).toBeVisible();
  await expect(box(section.certifications.subtitle)).toHaveValue("Scuola del porto (demo)");
  await expect(paper.getByRole("button", { name: /2019/ })).toBeVisible();
  await expect(paper.getByText(cvs.printWords.privacy)).toBeVisible();
  for (const width of [1366, 1024, 820]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNothingCutOff(page);
  }
});

test("a member says where each skill was used, and takes the years from the dates", async ({
  page,
  messages,
}) => {
  const { cvs } = messages;
  const { entry, section, tags, use } = cvs;
  const { picker, years, remove, saved } = partsOf(page, messages);
  await makeCv(page, messages, "One");
  await page.keyboard.type("react");
  await page.keyboard.press("Enter");
  await expect(years("React")).toBeVisible();
  const box = (name: string) => page.getByRole("textbox", { name, exact: true });
  const tagPicker = page.getByRole("combobox", { name: cvs.picker.tagLabel });
  const untag = (skill: string) =>
    page.getByRole("button", { name: fill(tags.remove, { skill }), exact: true });
  const row = (skill: string) => page.getByRole("listitem").filter({ has: remove(skill) });
  const tag = async (typed: string, skill: string) => {
    await tagPicker.fill(typed);
    await page.keyboard.press("Enter");
    await expect(untag(skill)).toBeVisible();
    await expect(tagPicker).toBeFocused();
  };

  // Four years in all, two of them in both jobs.
  for (const [role, start, end] of [
    ["Junior developer", "2018", "2020"],
    ["Lead developer", "2019", "2021"],
  ] as const) {
    await page.getByRole("button", { name: section.experience.add }).click();
    await page.keyboard.type(role);
    await box(entry.start).fill(start);
    await page.getByRole("checkbox", { name: section.experience.ongoing }).press("Space");
    await box(entry.end).fill(end);
    await tag("react", "React");
  }
  await page.getByRole("button", { name: section.projects.add }).click();
  await page.keyboard.type("Orari delle maree (demo)");
  await tag("react", "React");
  await tag("k8s", "Kubernetes");
  await expect(years("Kubernetes"), "a new one is on the CV too").toHaveValue("");
  await expect(row("Kubernetes")).toContainText("1");
  await expectAccessible(page);
  await tagPicker.fill("re");
  await expect(page.getByRole("listbox").getByRole("option").first()).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press("Escape");
  await tagPicker.fill("");
  await expectNothingCutOff(page);
  await expectBigTargets(page.locator("main"));

  const suggestion = row("React").getByRole("button", { name: /4 .*2/ });
  await expect(years("React")).toHaveValue("");
  await suggestion.click();
  await expect(years("React")).toHaveValue("4");
  await expect(years("React")).toBeFocused();
  await expect(saved).toBeVisible();

  // Undo brings the tags back, also once the page is left.
  await box(section.experience.title).first().click();
  await page.getByRole("button", { name: entry.remove, exact: true }).click();
  await expect(box(section.experience.title)).toHaveCount(1);
  await page.getByRole("link", { name: cvs.all }).click();
  await expect(page).toHaveURL("/cvs");
  await page.getByRole("button", { name: entry.undo }).click();
  await expect(page).toHaveURL(/\/cvs\/.+/);
  await expect(box(section.experience.title)).toHaveCount(2);
  await expect(row("React")).toContainText("2");
  await box(section.experience.title).first().click();
  await expect(untag("React")).toBeVisible();

  await remove("React").click();
  await expect(untag("React")).toBeHidden();
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(picker).toBeVisible();
  await expect(years("React")).toBeHidden();
  await box(section.projects.title).click();
  await expect(untag("Kubernetes")).toBeVisible();
  await expect(untag("React")).toBeHidden();
  await remove("Kubernetes").click();
  await expect(page.getByText(use.none)).toHaveCount(0);
  for (const width of [1366, 1024, 820]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNothingCutOff(page);
  }
});

test("a member picks the other template and what prints with it, and finds it again", async ({
  page,
  messages,
  app,
}) => {
  const { cvs } = messages;
  const { printWords } = cvs;
  const { picker, years, saved } = partsOf(page, messages);
  await makeCv(page, messages, "One");
  for (const skill of ["React", "TypeScript"]) {
    await picker.fill(skill);
    await picker.press("Enter");
    await expect(years(skill)).toBeVisible();
  }
  await years("React").fill("4");
  await expect(saved).toBeVisible();
  const react = await app.DB.prepare("SELECT id FROM skill WHERE slug = 'react'").first<number>(
    "id",
  );
  const entry = { start: "2019-03", end: null, description: null, highlights: ["One"] };
  const job = {
    ...entry,
    id: "job-01",
    role: "Lead developer",
    organisation: "Cantiere Nove (demo)",
  };
  const school = { start: "2014", end: "2018", notes: null, institution: "Università (demo)" };
  const experience = [{ ...job, location: "Genova", skillIds: [react] }];
  const education = [{ ...school, id: "edu-01", qualification: "Laurea in Informatica" }];
  await app.DB.prepare(
    "UPDATE cv SET content = json_set(content, '$.experience', json(?), '$.education', json(?))",
  )
    .bind(JSON.stringify(experience), JSON.stringify(education))
    .run();
  await page.reload();

  const paper = page.getByRole("group", { name: cvs.page });
  const headings = paper.getByRole("heading", { level: 2 });
  await expect(headings.first()).toHaveText(printWords.summary);
  await expect(paper.getByText(`${printWords.tech}: React`)).toBeVisible();
  await page.getByText(cvs.settings).click();
  await page.getByRole("combobox", { name: cvs.template }).selectOption({ label: cvs.compact });
  await page.getByRole("checkbox", { name: cvs.skillYears }).press("Space");
  const four = printWords.manyYears.replace("{years}", "4");
  const group = paper.getByText(`${printWords.groups.frameworks}: React · ${four}`);
  await expect(headings.first()).toHaveText(printWords.skills);
  await expect(group).toBeVisible();
  await expect(saved).toBeVisible();

  await page.reload();
  await expect(group).toBeVisible();
  await page.getByRole("button", { name: cvs.section.certifications.add }).click();
  await expectAccessible(page);
  for (const width of [1680, 1366, 1024, 820]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNothingCutOff(page);
  }
  await expectBigTargets(page.locator("main"));

  await page.setViewportSize({ width: 390, height: 800 });
  const reading = page.getByRole("group", { name: cvs.reading });
  await expect(reading.getByText(`React · ${four}`)).toBeVisible();
  await expect(reading.getByText(`${printWords.tech}: React`)).toBeVisible();
});

test("what a CV lacks is counted, and one press leads to it", async ({ page, messages }) => {
  const { cvs } = messages;
  const { field, saved } = partsOf(page, messages);
  const check = page.getByRole("button", { name: /(to check|da controllare)$/ });
  await makeCv(page, messages, "One");
  await expect(check).toHaveText(/^2 /);
  await field("fullName").fill("Alex Rossi (demo)");
  await page.getByRole("button", { name: cvs.section.experience.add }).click();
  await expect(check).toHaveText(/^4 /);
  await page.keyboard.type("Lead developer");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Cantiere Nove (demo)");
  for (const width of [1366, 1024, 820]) {
    await page.setViewportSize({ width, height: 700 });
    await field("fullName").click();
    await check.click();
    if (!(await field("email").evaluate((one) => one === document.activeElement)))
      await check.click();
    await expect(page.getByText(cvs.check.contact)).toBeVisible();
    const bar = check.locator("..");
    expect((await bar.boundingBox())?.height, "the page stays where it is").toBeLessThanOrEqual(56);
    await check.click();
    const start = page.getByRole("textbox", { name: cvs.entry.start });
    await expect(start).toBeFocused();
    await expect(start).toBeInViewport();
    await expect(page.getByText(cvs.check.experience.start)).toBeVisible();
  }
  await expect(saved).toBeVisible();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.locator("main"));
});

test("a damaged CV shows all it has, keeps its skills, and can be downloaded and deleted", async ({
  page,
  messages,
  app,
}) => {
  const { cvs } = messages;
  const { repair } = cvs;
  const { picker, years, saved, field, toast } = partsOf(page, messages);
  await makeCv(page, messages, "One");
  const stored = JSON.stringify({
    basics: { fullName: "Alex Rossi (demo)", location: { city: "Torino" }, links: [] },
    experience: [
      { id: "job-01", role: "Backend developer", start: "spring 2021", highlights: ["Kept it up"] },
    ],
  });
  const damage = app.DB.prepare("UPDATE cv SET content = ?, content_schema_version = 1");
  await damage.bind(stored).run();
  await page.goto("/cvs");
  await expect(page.getByText(repair.tag)).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("link", { name: "One", exact: true }).click();
  await expect(page.getByText(repair.title)).toBeVisible();
  for (const text of ["Alex Rossi (demo)", "Torino", "Backend developer", "spring 2021"])
    await expect(page.getByText(text)).toBeVisible();
  await expect(field("fullName")).toBeHidden();
  await expectAccessible(page);
  await expectNothingCutOff(page);
  await expectBigTargets(page.locator("main"));

  await picker.fill("react");
  await picker.press("Enter");
  await expect(years("React")).toBeVisible();
  await expect(saved).toBeVisible();
  const row = await app.DB.prepare("SELECT content FROM cv").first<{ content: string }>();
  expect(row?.content, "nothing of it is lost").toBe(stored);

  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: repair.download }).click();
  expect((await downloading).suggestedFilename()).toBe("One-saved-data.json");
  await page.getByRole("button", { name: cvs.deleteThis, exact: true }).click();
  await page.getByRole("button", { name: cvs.deleteConfirm }).click();
  await expect(toast(fill(cvs.deleted, { name: "One" }))).toBeVisible();
  await expect(page).toHaveURL("/cvs");
  await expect(page.getByRole("heading", { name: cvs.emptyTitle })).toBeVisible();
});

test("on a phone a member adds skills, and changes the active CV", async ({ page, messages }) => {
  const { cvs } = messages;
  const { picker, years, saved, active, toast } = partsOf(page, messages);
  await page.setViewportSize({ width: 390, height: 800 });
  await makeCv(page, messages, "One");
  await picker.fill("react");
  await page.getByRole("listbox").getByRole("option").first().click();
  await expect(picker).toBeFocused();
  await expect(years("React")).toBeVisible();
  await expect(saved).toBeVisible();
  const fields = page.locator("main").locator("input, select").filter({ visible: true });
  for (const field of await fields.all()) {
    const { height, fontSize } = await field.evaluate((element) => ({
      height: (element.closest("label:has(svg)") ?? element).getBoundingClientRect().height,
      fontSize: getComputedStyle(element).fontSize,
    }));
    expect(height).toBeGreaterThanOrEqual(40);
    expect(fontSize, "iOS zooms into smaller ones").toBe("16px");
  }

  await makeCv(page, messages, "Two");
  await expect(active.locator("option:checked"), "the first CV stays active").toHaveText("One");
  await active.selectOption({ label: "Two" });
  await expect(toast(fill(cvs.nowActive, { name: "Two" }))).toBeVisible();
  await expect(page.locator("main").getByText(cvs.active, { exact: true })).toBeVisible();
  await page.goto("/cvs");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([/^Two/, /^One/]);
  await expectAccessible(page);
  await expectNothingCutOff(page);
});

test("deleting the active CV hands over to another one", async ({ page, messages }) => {
  const { cvs, shell } = messages;
  const { active, toast } = partsOf(page, messages);
  await makeCv(page, messages, "One");
  await makeCv(page, messages, "Two");
  await page.goto("/cvs");
  await page.getByRole("button", { name: fill(cvs.delete, { name: "One" }) }).press("Enter");
  const alert = page.getByRole("alertdialog", { name: cvs.deleteTitle });
  await expect(alert.getByRole("button", { name: cvs.cancel })).toBeFocused();
  await expectAccessible(page);
  await alert.getByRole("button", { name: cvs.deleteConfirm }).press("Enter");
  await expect(toast(fill(cvs.deletedNewActive, { name: "One", active: "Two" }))).toBeVisible();
  await expect(active.locator("option:checked")).toHaveText("Two");
  await expect(page.locator("#content")).toBeFocused();
  await page.getByRole("button", { name: fill(cvs.delete, { name: "Two" }) }).click();
  await alert.getByRole("button", { name: cvs.deleteConfirm }).click();
  await expect(page.getByRole("heading", { name: cvs.emptyTitle })).toBeVisible();
  await expect(
    page.getByRole("link", { name: shell.noCv }).filter({ visible: true }),
  ).toBeVisible();
});

test("a CV that can't be saved says so, and is saved once the server answers again", async ({
  page,
  messages,
}) => {
  const { cvs } = messages;
  const { picker, years, saved } = partsOf(page, messages);
  await makeCv(page, messages, "One");
  await page.route("**/cvs/**", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await picker.fill("react");
  await picker.press("Enter");
  await expect(page.getByRole("status").getByText(cvs.retrying)).toBeVisible();
  await expectAccessible(page);
  await page.unroute("**/cvs/**");
  await expect(saved).toBeVisible();
  await page.reload();
  await expect(years("React")).toBeVisible();
});

test("nobody opens another user's CV, and a full list says how many fit", async ({
  page,
  messages,
  signInAs,
}) => {
  const { cvs, notFound } = messages;
  const { newCv, dialog } = partsOf(page, messages);
  await makeCv(page, messages, "One");
  const address = page.url();
  await signInAs("user");
  await page.goto(address);
  await expect(page.getByRole("heading", { name: notFound.title })).toBeVisible();

  for (const name of ["A", "B", "C", "D", "E"]) await makeCv(page, messages, name);
  await page.goto("/cvs");
  await newCv.click();
  const cap = cvs.capDemo.replace("{cap, number}", "5");
  await expect(page.getByRole("status").getByText(cap)).toBeVisible();
  await expect(dialog).toBeHidden();
});
