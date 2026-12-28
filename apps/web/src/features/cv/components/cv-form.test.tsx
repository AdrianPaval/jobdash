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
const CV: Cv = {
  id: "cv-1",
  name: "Frontend",
  language: "en",
  isActive: true,
  updatedAt: new Date(0),
  targetRoleId: 7,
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
      <CvForm cv={cv} skills={SKILLS} roles={ROLES} maxSkills={80} save={save} />
      <a href="/jobs?q=react">Search</a>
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

test("a change is saved after a pause, once and alone", async () => {
  await renderForm();
  await years("React").fill("1");
  await years("React").fill("12");
  expect(saves()).toEqual([]);
  await expect.element(page.getByText(/^Saved \d\d:\d\d$/)).toBeVisible();
  expect(saves()).toEqual([{ id: "cv-1", setSkills: [{ skillId: 3, years: 12, level: null }] }]);
});

test("settings are saved, and a role can be taken away", async () => {
  await renderForm();
  await page.getByRole("textbox", { name: t.name }).fill("Data");
  await page.getByRole("combobox", { name: t.language }).selectOptions("it");
  await page.getByRole("combobox", { name: t.role }).selectOptions(t.noRole);
  await expect
    .poll(saves)
    .toEqual([{ id: "cv-1", name: "Data", language: "it", targetRoleId: null }]);
  await expect
    .poll(() => router.refresh, { message: "the rail shows the new name" })
    .toHaveBeenCalled();
});

test("a CV keeps its name while the field is empty", async () => {
  await renderForm();
  const name = page.getByRole("textbox", { name: t.name });
  await name.fill(" ");
  await expect.element(page.getByText(t.nameNeeded)).toBeVisible();
  await years("React").fill("5");
  await expect.poll(saves).toHaveLength(1);
  expect(saves()[0]).not.toHaveProperty("name");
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
  await expect.poll(saves).toHaveLength(1);
  expect(saves()[0]).toEqual({ id: "cv-1", removeSkills: [4, 1, 3, 2] });
});

test("a language has a level instead of years, and a wrong number of years isn't saved", async () => {
  await renderForm();
  await expect.element(years("English")).not.toBeInTheDocument();
  await years("React").fill("41");
  await expect.element(page.getByText(t.yearsWrong)).toBeVisible();
  await expect.element(years("React")).toHaveAttribute("aria-invalid", "true");
  const level = page.getByRole("combobox", { name: t.level.replace("{skill}", "English") });
  await level.selectOptions(t.native);
  await expect
    .poll(saves)
    .toEqual([{ id: "cv-1", setSkills: [{ skillId: 2, years: null, level: "native" }] }]);
});

test("a save that fails is tried again, with what changed since", async () => {
  save.mockRejectedValueOnce(new Error("offline"));
  await renderForm();
  await years("React").fill("5");
  await expect.element(page.getByText(t.retrying).first()).toBeVisible();
  await page.getByRole("combobox", { name: t.role }).selectOptions("Data analyst");
  await expect.poll(saves).toHaveLength(2);
  expect(saves()[1]).toEqual({
    id: "cv-1",
    targetRoleId: 8,
    setSkills: [{ skillId: 3, years: 5, level: null }],
  });
  await expect.element(page.getByText(/^Saved/)).toBeVisible();
  save.mockRejectedValueOnce(new Error("offline"));
  await years("React").fill("6");
  await expect.poll(saves, { timeout: 5000 }).toHaveLength(4);
  expect(saves()[3], "tried again without a new change").toEqual(saves()[2]);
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

test("a CV that is full has no picker, and a retired skill says so", async () => {
  const skills = Array.from({ length: 80 }, (_, index) => ({
    ...onCv(3),
    skillId: index + 10,
    label: { en: `Skill ${index}`, it: `Skill ${index}` },
    isRetired: index === 0,
  }));
  await renderForm({ ...CV, skills });
  await expect.element(page.getByText(t.skillsFull)).toBeVisible();
  await expect.element(picker()).not.toBeInTheDocument();
  await expect.element(page.getByText(t.retired, { exact: true })).toBeVisible();
});

test("names follow the CV's language, not the page's, and axe finds nothing", async () => {
  const screen = await renderForm({ ...CV, language: "en", skills: [onCv(1)] }, "it");
  await expect
    .element(page.getByRole("button", { name: it.cvs.remove.replace("{skill}", "Accessibility") }))
    .toBeVisible();
  expect((await axe.run(screen.container)).violations).toEqual([]);
});
