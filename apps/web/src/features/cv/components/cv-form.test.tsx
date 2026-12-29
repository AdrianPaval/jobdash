import type { Cv, RoleOption, SkillOption } from "@jobdash/core";
import type { CvChanges } from "@jobdash/core/schemas";
import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import en from "../../../../messages/en.json";
import it from "../../../../messages/it.json";
import { CvForm } from "./cv-form";

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const skill = (id: number, en: string, it = en, isLanguage = false): SkillOption => ({
  id,
  label: { en, it },
  aliases: [],
  isLanguage,
});
const SKILLS = [
  skill(1, "Accessibility", "Accessibilità"),
  skill(2, "English", "Inglese", true),
  skill(3, "React"),
  skill(4, "TypeScript"),
];
const ROLES: RoleOption[] = [
  { id: 7, label: { en: "Frontend developer", it: "Sviluppatore frontend" } },
  { id: 8, label: { en: "Data analyst", it: "Analista dati" } },
];
const onCv = (id: number, years: number | null = null) => {
  const found = SKILLS.find((one) => one.id === id);
  if (!found) throw new Error(`No skill ${id}`);
  const { label, isLanguage } = found;
  return { skillId: id, label, isLanguage, isRetired: false, years, level: null };
};
const LIMITS = {
  name: 80,
  skills: 80,
  years: 40,
  levels: ["A1", "A2", "B1", "B2", "C1", "C2", "native"],
} as const;
const CV: Cv = {
  id: "cv-1",
  name: "Frontend",
  language: "en",
  isActive: true,
  updatedAt: new Date(0),
  targetRoleId: 7,
  role: { en: "Frontend developer", it: "Sviluppatore frontend" },
  skills: [onCv(3, 4), onCv(2)],
};

const saved = () => Promise.resolve({ ok: true, value: undefined } as const);
const save = vi.fn<(changes: CvChanges) => ReturnType<typeof saved>>();
beforeEach(() => {
  vi.clearAllMocks();
  save.mockImplementation(saved);
});

const renderForm = (cv = CV, locale: "en" | "it" = "en") => {
  const { cvs, errors } = { en, it }[locale];
  return render(
    <NextIntlClientProvider locale={locale} messages={{ cvs, errors }}>
      <CvForm cv={cv} skills={SKILLS} roles={ROLES} limits={LIMITS} save={save} />
      <a href="/jobs?q=react">Search</a>
      <button type="button">Sign out</button>
    </NextIntlClientProvider>,
  );
};
const t = en.cvs;
const years = (name: string) =>
  page.getByRole("textbox", { name: t.years.replace("{skill}", name) });
const remove = (name: string) =>
  page.getByRole("button", { name: t.remove.replace("{skill}", name) });
const picker = () => page.getByRole("combobox", { name: t.picker.label });
/** The changes of each save so far. */
const saves = () => save.mock.calls.map(([changes]) => changes);
/** What all of them come to. A slow computer may split one pause into two. */
function outcome() {
  const skills = new Map<number, unknown>();
  let settings = {};
  for (const { setSkills = [], removeSkills = [], ...rest } of saves()) {
    settings = { ...settings, ...rest };
    for (const one of setSkills) skills.set(one.skillId, one);
    for (const id of removeSkills) skills.set(id, null);
  }
  return { ...settings, skills: Object.fromEntries(skills) };
}

test("a change is saved by itself, and alone", async () => {
  await renderForm();
  await years("React").fill("12");
  await expect.element(page.getByText(/^Saved \d\d:\d\d$/)).toBeVisible();
  expect(saves()).toEqual([{ id: "cv-1", setSkills: [{ skillId: 3, years: 12, level: null }] }]);
});

test("settings are saved, and a role can be taken away", async () => {
  await renderForm();
  await page.getByRole("textbox", { name: t.name }).fill("Data");
  await page.getByRole("combobox", { name: t.language }).selectOptions("it");
  await page.getByRole("combobox", { name: t.role }).selectOptions(t.noRole);
  await expect
    .poll(outcome)
    .toEqual({ id: "cv-1", name: "Data", language: "it", targetRoleId: null, skills: {} });
  await expect
    .poll(() => router.refresh, { message: "the rail shows the new name" })
    .toHaveBeenCalled();
});

test("a CV keeps its name while the field is empty", async () => {
  await renderForm();
  const name = page.getByRole("textbox", { name: t.name });
  await name.click();
  for (let left = CV.name.length; left > 0; left--) await userEvent.keyboard("{Backspace}");
  await expect.element(page.getByText(t.nameNeeded)).toBeVisible();
  await expect.element(name).toHaveAttribute("aria-invalid", "true");
  await years("React").fill("5");
  await expect.poll(outcome).toMatchObject({ skills: { 3: { years: 5 } } });
  expect({ name: CV.name, ...outcome() }.name, "no half of a name is left").toBe(CV.name);
});

test("leaving the form saves at once, for example to sign out", async () => {
  await renderForm();
  await years("React").fill("5");
  const before = performance.now();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect.poll(saves).toHaveLength(1);
  expect(performance.now() - before).toBeLessThan(700);
});

test("a role that has left the list still shows, and can be taken away", async () => {
  const role = { en: "Webmaster", it: "Webmaster" };
  await renderForm({ ...CV, targetRoleId: 99, role });
  const select = page.getByRole("combobox", { name: t.role });
  await expect.element(select).toHaveDisplayValue("Webmaster");
  await select.selectOptions(t.noRole);
  await expect.poll(outcome).toMatchObject({ targetRoleId: null });
});

test("skills are added and removed, and the focus never gets lost", async () => {
  await renderForm();
  await picker().click();
  await userEvent.keyboard("typ{Enter}acc{Enter}");
  await expect.element(years("TypeScript")).toBeVisible();
  const names = () =>
    page
      .getByRole("textbox", { name: /^Years using/ })
      .elements()
      .map((element) => element.getAttribute("aria-label"));
  expect(names(), "in the order of the alphabet").toEqual(
    ["Accessibility", "React", "TypeScript"].map((name) => t.years.replace("{skill}", name)),
  );
  await remove("React").click();
  await expect.element(remove("TypeScript")).toHaveFocus();
  await remove("TypeScript").click();
  await remove("Accessibility").click();
  await expect.element(remove("English")).toHaveFocus();
  await remove("English").click();
  await expect.element(picker()).toHaveFocus();
  await expect
    .poll(outcome)
    .toEqual({ id: "cv-1", skills: { 1: null, 2: null, 3: null, 4: null } });
});

test("a language has a level instead of years, and a wrong number of years isn't saved", async () => {
  await renderForm();
  await expect.element(years("English")).not.toBeInTheDocument();
  await years("React").fill("41");
  await expect.element(page.getByText(t.yearsWrong.replace("{max, number}", "40"))).toBeVisible();
  await expect.element(years("React")).toHaveAttribute("aria-invalid", "true");
  const level = page.getByRole("combobox", { name: t.level.replace("{skill}", "English") });
  await level.selectOptions(t.native);
  await expect
    .poll(saves)
    .toEqual([{ id: "cv-1", setSkills: [{ skillId: 2, years: null, level: "native" }] }]);
});

test("a save that fails says so, and the edit isn't lost", async () => {
  save.mockRejectedValueOnce(new Error("offline"));
  await renderForm();
  await years("React").fill("5");
  await expect.element(page.getByRole("status").getByText(t.retrying)).toBeVisible();
  await expect.element(page.getByText(/^Saved/)).toBeVisible();
  expect(saves()).toHaveLength(2);
  expect(saves()[1]).toEqual(saves()[0]);
});

test("a link waits for the save, so that the next page is never of an older CV", async () => {
  let finish: () => void = () => undefined;
  save.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({ ok: true, value: undefined });
      }),
  );
  await renderForm();
  await years("React").fill("5");
  await page.getByRole("link", { name: "Search" }).click();
  await expect.poll(saves, { message: "at once, not after the pause" }).toHaveLength(1);
  expect(router.push).not.toHaveBeenCalled();
  finish();
  await expect.poll(() => router.push.mock.calls).toEqual([["/jobs?q=react"]]);
});

test("leaving in any other way still saves, and the pages kept by the browser are read again", async () => {
  const screen = await renderForm();
  await years("React").fill("5");
  await screen.unmount();
  await expect.poll(saves).toHaveLength(1);
  await expect.poll(() => router.refresh).toHaveBeenCalledOnce();
});

test("the last skill that fits keeps the focus, and then the CV says it is full", async () => {
  const skills = Array.from({ length: 79 }, (_, index) => ({
    ...onCv(3),
    skillId: index + 10,
    label: { en: `Skill ${index}`, it: `Skill ${index}` },
    isRetired: index === 0,
  }));
  await renderForm({ ...CV, skills });
  await expect.element(page.getByText(t.skillsFull)).not.toBeInTheDocument();
  await picker().click();
  await userEvent.keyboard("typ{Enter}");
  await expect.element(page.getByText(t.skillsFull)).toBeVisible();
  await expect.element(picker()).toHaveFocus();
  await userEvent.keyboard("acc{Enter}");
  await expect.element(years("Accessibility")).not.toBeInTheDocument();
  await expect.element(page.getByText(t.retired, { exact: true })).toBeVisible();
});

test("names follow the CV's language, not the page's, and axe finds nothing", async () => {
  const screen = await renderForm({ ...CV, language: "en", skills: [onCv(1)] }, "it");
  await expect
    .element(page.getByRole("button", { name: it.cvs.remove.replace("{skill}", "Accessibility") }))
    .toBeVisible();
  expect((await axe.run(screen.container)).violations).toEqual([]);
});
