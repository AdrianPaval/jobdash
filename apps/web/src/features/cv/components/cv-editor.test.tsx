import type { Cv, MarketFit, RoleOption, Scope, SkillOption } from "@jobdash/core";
import type { CvChanges, CvText } from "@jobdash/core/schemas";
import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { ToastProvider } from "@/ui/toast";
import en from "../../../../messages/en.json";
import it from "../../../../messages/it.json";
import { CvEditor } from "./cv-editor";

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const server = vi.hoisted(() => ({
  saveScope: vi.fn(() => Promise.resolve({ ok: true })),
  duplicateCv: vi.fn(),
  makeCvActive: vi.fn(() => Promise.resolve({ ok: true })),
}));
vi.mock("@/features/jobs/actions", () => server);
vi.mock("../actions", () => server);

const skill = (id: number, en: string, it = en, isLanguage = false): SkillOption => ({
  id,
  label: { en, it },
  aliases: [],
  category: isLanguage ? "spoken_language" : "framework_library",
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
  const { label, category, isLanguage } = found;
  return { skillId: id, label, category, isLanguage, isRetired: false, years, level: null };
};
const LIMITS = {
  name: 80,
  skills: 80,
  years: 40,
  levels: ["A1", "A2", "B1", "B2", "C1", "C2", "native"],
  text: { fullName: 100, headline: 120, email: 254, phone: 40, city: 100, summary: 1200 },
  entry: {
    title: 120,
    location: 100,
    long: 1500,
    url: 500,
    highlight: 300,
    highlights: 8,
    tags: 3,
    count: { experience: 20, projects: 15, education: 10, certifications: 20 },
  },
  link: { count: 2, label: 40, url: 500 },
  email: String.raw`^[^\s@]+@[^\s@]+\.[a-z]{2,}$`,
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
  template: "letter",
  templateOptions: { techLine: true, skillYears: false },
  clonedFrom: null,
  needsTranslation: false,
  content: {
    basics: {
      fullName: "Alex Rossi",
      headline: "Frontend developer",
      email: null,
      phone: null,
      location: { city: null, country: null },
      links: [],
    },
    summary: null,
    experience: [],
    education: [],
    projects: [],
    certifications: [],
    privacyConsent: false,
  },
};

const SCOPE: Scope = { remote: false, italy: true };
const ROLE = { id: 7, label: { en: "Frontend developer", it: "Sviluppatore frontend" }, jobs: 40 };
const asked = (id: number, demand: number, share = demand) => ({
  id,
  label: SKILLS.find((one) => one.id === id)?.label ?? { en: "Docker", it: "Docker" },
  demand,
  share,
  required: { status: "insufficient", n: 0 } as const,
  isOnCv: false,
});
/** TypeScript, React, Docker and English, which counts half. */
const MARKET: MarketFit = {
  status: "ok",
  role: ROLE,
  fit: { percent: 0, covered: 0, of: 4 },
  asOf: "2026-12-31",
  since: "2026-12-27",
  isRequiredKnown: false,
  skills: [asked(4, 0.6), asked(3, 0.5), asked(9, 0.3), asked(2, 0.1, 0.2)],
};
const readMarket =
  vi.fn<(input: { id: string; scope: Scope }) => Promise<{ ok: true; value: MarketFit }>>();

const saved = () => Promise.resolve({ ok: true, value: {} } as const);
const save = vi.fn<(changes: CvChanges) => ReturnType<typeof saved>>();
beforeEach(() => {
  vi.clearAllMocks();
  save.mockImplementation(saved);
  readMarket.mockResolvedValue({ ok: true, value: MARKET });
});

const words = { en: en.cvs.printWords, it: it.cvs.printWords };
const renderEditor = (cv = CV, locale: "en" | "it" = "en", market: MarketFit = MARKET) => {
  const { cvs, errors, insights, jobs } = { en, it }[locale];
  return render(
    <NextIntlClientProvider locale={locale} messages={{ cvs, errors, insights, jobs }}>
      <ToastProvider dismiss="Dismiss">
        <CvEditor
          {...{ cv, market, readMarket, words, save }}
          skills={SKILLS}
          roles={ROLES}
          limits={LIMITS}
          scope={SCOPE}
        />
      </ToastProvider>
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
const field = (name: keyof typeof t.text) =>
  page.getByRole("textbox", { name: t.text[name], exact: true });
const openSettings = () => page.getByText(t.settings).click();
const picker = () => page.getByRole("combobox", { name: t.picker.label });
/** The changes of each save so far. */
const saves = () => save.mock.calls.map(([changes]) => changes);
/** What all of them come to. A slow computer may split one pause into two. */
function outcome() {
  const skills = new Map<number, unknown>();
  let settings = {};
  let text: CvText = {};
  for (const { setSkills = [], removeSkills = [], text: typed, ...rest } of saves()) {
    settings = { ...settings, ...rest };
    text = { ...text, ...typed };
    for (const one of setSkills) skills.set(one.skillId, one);
    for (const id of removeSkills) skills.set(id, null);
  }
  return {
    ...settings,
    ...(Object.keys(text).length > 0 && { text }),
    skills: Object.fromEntries(skills),
  };
}

test("a change is saved by itself, and alone", async () => {
  await renderEditor();
  await years("React").fill("12");
  await expect.element(page.getByText(/^Saved \d\d:\d\d$/)).toBeVisible();
  expect(saves()).toEqual([{ id: "cv-1", setSkills: [{ skillId: 3, years: 12, level: null }] }]);
});

test("settings are saved, and a role can be taken away", async () => {
  await renderEditor();
  await openSettings();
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
  await renderEditor();
  await openSettings();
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
  await renderEditor();
  await years("React").fill("5");
  const before = performance.now();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect.poll(saves).toHaveLength(1);
  expect(performance.now() - before).toBeLessThan(700);
});

test("a role that has left the list still shows, and can be taken away", async () => {
  const role = { en: "Webmaster", it: "Webmaster" };
  await renderEditor({ ...CV, targetRoleId: 99, role });
  await openSettings();
  const select = page.getByRole("combobox", { name: t.role });
  await expect.element(select).toHaveDisplayValue("Webmaster");
  await select.selectOptions(t.noRole);
  await expect.poll(outcome).toMatchObject({ targetRoleId: null });
});

test("skills are added and removed, and the focus never gets lost", async () => {
  await renderEditor(CV, "en", { status: "no_day" });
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
  await renderEditor();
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
  await renderEditor();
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
        finish = () => resolve({ ok: true, value: {} });
      }),
  );
  await renderEditor();
  await years("React").fill("5");
  await page.getByRole("link", { name: "Search" }).click();
  await expect.poll(saves, { message: "at once, not after the pause" }).toHaveLength(1);
  expect(router.push).not.toHaveBeenCalled();
  finish();
  await expect.poll(() => router.push.mock.calls).toEqual([["/jobs?q=react"]]);
});

test("leaving in any other way still saves, and the pages kept by the browser are read again", async () => {
  const screen = await renderEditor();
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
  await renderEditor({ ...CV, skills });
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
  const screen = await renderEditor({ ...CV, language: "en", skills: [onCv(1)] }, "it");
  await expect
    .element(page.getByRole("button", { name: it.cvs.remove.replace("{skill}", "Accessibility") }))
    .toBeVisible();
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

test("the page shows what the CV says, and typing on it saves only that field", async () => {
  await renderEditor();
  await expect.element(field("fullName")).toHaveValue("Alex Rossi");
  await expect.element(field("headline")).toHaveValue("Frontend developer");
  await field("summary").fill("Builds boats.\nAnd apps.");
  await expect.poll(saves).toEqual([{ id: "cv-1", text: { summary: "Builds boats.\nAnd apps." } }]);
});

test("typing goes on during a save, a failed one too, and no key or focus is lost", async () => {
  const answers: (() => void)[] = [];
  save.mockImplementation(
    () =>
      new Promise((resolve, reject) => {
        answers.push(
          answers.length === 1
            ? () => {
                reject(new Error("offline"));
              }
            : () => {
                resolve({ ok: true, value: {} });
              },
        );
      }),
  );
  await renderEditor();
  await field("summary").click();
  await userEvent.keyboard("One");
  await expect.poll(saves).toHaveLength(1);
  await userEvent.keyboard(" two");
  answers[0]?.();
  await expect.poll(saves).toHaveLength(2);
  await userEvent.keyboard(" three");
  answers[1]?.();
  await expect.element(page.getByRole("status").getByText(t.retrying)).toBeVisible();
  await userEvent.keyboard(" four");
  await expect.element(field("summary")).toHaveFocus();
  await expect.element(field("summary")).toHaveValue("One two three four");
  await expect
    .poll(() => saves().at(-1), { timeout: 5000 })
    .toEqual({
      id: "cv-1",
      text: { summary: "One two three four" },
    });
  answers.at(-1)?.();
  await expect.element(page.getByText(/^Saved/)).toBeVisible();
});

test("only plain text goes in, and a field of one line stays one line", async () => {
  await renderEditor();
  const paste = async (name: "summary" | "headline") => {
    await field(name).fill("");
    await field(name).click();
    const clipboard = new DataTransfer();
    clipboard.setData("text/html", "<b>Boats</b><br><i>and apps</i>");
    clipboard.setData("text/plain", "Boats\nand apps");
    const target = document.activeElement as HTMLTextAreaElement;
    const isAllowed = target.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: clipboard, bubbles: true, cancelable: true }),
    );
    expect(isAllowed, "the browser's own paste, which takes the plain text").toBe(true);
    document.execCommand("insertText", false, clipboard.getData("text/plain"));
  };
  await paste("summary");
  await expect.element(field("summary")).toHaveValue("Boats\nand apps");
  await paste("headline");
  await userEvent.keyboard("{Enter}!");
  await expect.element(field("headline")).toHaveValue("Boats and apps!");
});

test("half an email address waits, says so, and holds up nothing else", async () => {
  await renderEditor();
  await field("email").fill("alex@exa");
  await expect.element(page.getByText(t.emailWrong)).not.toBeInTheDocument();
  await field("phone").fill("+39 000");
  await expect.element(page.getByRole("status").getByText(t.emailWrong)).toBeVisible();
  await expect.element(field("email")).toHaveAttribute("aria-invalid", "true");
  await expect.poll(outcome).toEqual({ id: "cv-1", text: { phone: "+39 000" }, skills: {} });

  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  const leave = () => {
    (page.getByRole("link", { name: "Search" }).element() as HTMLElement).click();
  };
  leave();
  await expect.poll(() => confirm.mock.calls).toEqual([[t.leaveUnsaved]]);
  expect(router.push).not.toHaveBeenCalled();

  await field("email").fill("alex@example.com");
  await expect.element(page.getByText(t.emailWrong)).not.toBeInTheDocument();
  leave();
  await expect.poll(() => router.push.mock.calls).toHaveLength(1);
  expect(outcome()).toMatchObject({ text: { email: "alex@example.com" } });
  expect(confirm).toHaveBeenCalledOnce();
  confirm.mockRestore();
});

test("a job's half date waits, says so, and holds up nothing else", async () => {
  const job = {
    id: "job-01",
    role: "Developer",
    organisation: "Fiordo (demo)",
    location: null,
    start: "2021",
    end: null,
    description: null,
    highlights: [],
    skillIds: [3],
  };
  const content = CV.content && { ...CV.content, experience: [job] };
  await renderEditor({ ...CV, content });
  await page.getByRole("button", { name: /2021 – present/ }).click();
  await page.getByRole("textbox", { name: t.entry.start }).fill("20");
  await expect.element(page.getByText(t.entry.waiting)).not.toBeInTheDocument();
  await page.getByRole("textbox", { name: t.entry.location }).fill("Genova");
  await expect.element(page.getByText(t.entry.waiting)).toBeVisible();
  await expect
    .poll(outcome)
    .toMatchObject({ text: { experience: [{ id: "job-01", start: "2021", location: "Genova" }] } });

  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  const leave = () => {
    (page.getByRole("link", { name: "Search" }).element() as HTMLElement).click();
  };
  leave();
  await expect.poll(() => confirm.mock.calls).toEqual([[t.leaveUnsaved]]);
  await page.getByRole("textbox", { name: t.entry.start }).fill("2020-02");
  await expect.element(page.getByText(t.entry.waiting)).not.toBeInTheDocument();
  leave();
  await expect.poll(() => router.push.mock.calls).toHaveLength(1);
  expect(outcome()).toMatchObject({ text: { experience: [{ start: "2020-02" }] } });
  confirm.mockRestore();
});

const addLink = () => page.getByRole("button", { name: t.link.add });
const address = () => page.getByRole("textbox", { name: t.link.url });
const label = () => page.getByRole("textbox", { name: t.link.label });

test("a link is added at the end of the contact line, and saved with its https", async () => {
  const screen = await renderEditor();
  await addLink().click();
  await expect.element(label()).toHaveFocus();
  await userEvent.keyboard("Code{Tab}code.example/al");
  await expect.element(page.getByText(t.link.urlWrong)).not.toBeInTheDocument();
  await expect
    .element(page.getByRole("button", { name: t.link.edit.replace("{link}", "Code") }))
    .toHaveTextContent("Code");
  await expect
    .poll(outcome)
    .toMatchObject({ text: { links: [{ label: "Code", url: "https://code.example/al" }] } });
  expect((await axe.run(screen.container)).violations).toEqual([]);

  await addLink().click();
  await expect.element(page.getByText(t.link.full.replace("{max, number}", "2"))).toBeVisible();
  await expect.element(label().nth(1)).toHaveFocus();
  await page
    .getByRole("button", { name: t.link.remove.replace("{link}", t.link.untitled) })
    .click();
  await expect.element(label()).toHaveFocus();
  await page.getByRole("button", { name: t.link.remove.replace("{link}", "Code") }).click();
  await expect.element(addLink()).toHaveFocus();
  await expect.poll(outcome).toMatchObject({ text: { links: [] } });
});

test("half a web address waits, says so, and holds up nothing else", async () => {
  await renderEditor();
  await addLink().click();
  await label().fill("Code");
  await address().fill("code");
  await expect.element(page.getByText(t.entry.waiting)).not.toBeInTheDocument();
  await field("phone").fill("+39 000");
  await expect.element(page.getByText(t.entry.waiting)).toBeVisible();
  await expect.element(address()).toHaveAttribute("aria-invalid", "true");
  await expect
    .poll(outcome)
    .toMatchObject({ text: { phone: "+39 000", links: [{ label: "Code", url: null }] } });
  await address().fill("code.example");
  await field("phone").click();
  await expect.element(page.getByText(t.entry.waiting)).not.toBeInTheDocument();
});

test("only one tray is open, and each list is saved on its own", async () => {
  await renderEditor();
  const title = (section: "projects" | "certifications") =>
    page.getByRole("textbox", { name: t.section[section].title, exact: true });
  await page.getByRole("button", { name: t.section.projects.add }).click();
  await userEvent.keyboard("Tides");
  await page.getByRole("button", { name: t.section.certifications.add }).click();
  await expect.element(title("certifications")).toHaveFocus();
  await userEvent.keyboard("Skipper");
  await expect
    .element(page.getByRole("button", { name: t.entry.remove, exact: true }))
    .toBeVisible();
  await page.getByRole("textbox", { name: t.entry.issued }).fill("05/2019");
  await expect.element(page.getByRole("button", { name: /May 2019/ })).toBeVisible();
  await title("projects").click();
  await expect
    .element(page.getByRole("checkbox", { name: t.section.projects.ongoing }))
    .toBeVisible();
  await expect.element(page.getByRole("textbox", { name: t.entry.issued })).not.toBeInTheDocument();
  // By keyboard: without the app's styles the bar has no height of its own, so the page moves.
  (addLink().element() as HTMLElement).focus();
  await userEvent.keyboard("{Enter}");
  await expect
    .element(page.getByRole("button", { name: t.entry.remove, exact: true }))
    .not.toBeInTheDocument();
  await expect.poll(outcome).toMatchObject({
    text: {
      projects: [{ name: "Tides", url: null }],
      certifications: [{ name: "Skipper", issued: "2019-05" }],
    },
  });
  expect(outcome()).not.toHaveProperty("text.experience");
});

test("the consent line prints in the CV's language, and can be switched off", async () => {
  const content = CV.content && { ...CV.content, privacyConsent: true };
  await renderEditor({ ...CV, language: "it", content });
  const line = page.getByRole("group", { name: t.page }).getByText(it.cvs.printWords.privacy);
  await expect.element(line).toBeVisible();
  await openSettings();
  await page.getByRole("checkbox", { name: t.privacy }).click();
  await expect.element(line).not.toBeInTheDocument();
  await expect.poll(outcome).toMatchObject({ text: { privacyConsent: false } });
});

test("the bar names the field, and counts from 80% of its limit", async () => {
  await renderEditor();
  await field("phone").fill("1".repeat(31));
  await expect.element(page.getByText(/31 of 40/)).not.toBeInTheDocument();
  await userEvent.keyboard("1");
  await expect.element(page.getByText(/32 of 40/)).toBeVisible();
  await userEvent.keyboard("1".repeat(12));
  await expect.element(field("phone")).toHaveValue("1".repeat(40));
  await expect.element(page.getByRole("status").getByText("40 of 40")).toBeVisible();
});

test("a new role changes the headline on the page when the server says it did", async () => {
  save.mockResolvedValue({ ok: true, value: { newHeadline: "Data analyst" } });
  await renderEditor();
  await openSettings();
  await page.getByRole("combobox", { name: t.role }).selectOptions("Data analyst");
  await expect.element(field("headline")).toHaveValue("Data analyst");
  expect(saves()).toEqual([{ id: "cv-1", targetRoleId: 8 }]);
});

test("what the template prints follows the CV's language, and the skills beside it", async () => {
  await renderEditor({ ...CV, language: "it", skills: [onCv(1), onCv(3, 4), onCv(2)] });
  const paper = page.getByRole("group", { name: t.page });
  await expect.element(paper.getByRole("heading", { name: "Profilo" })).toBeVisible();
  await expect.element(paper.getByText("React · Accessibilità")).toBeVisible();
  await page
    .getByRole("combobox", { name: t.level.replace("{skill}", "Inglese") })
    .selectOptions(t.native);
  await expect.element(paper.getByText("Inglese (madrelingua)")).toBeVisible();
  await remove("React").click();
  await expect.element(paper.getByText("Accessibilità", { exact: true })).toBeVisible();
});

const textsOf = (found: { elements: () => Element[] }) =>
  found.elements().map((one) => one.textContent);
const JOB = {
  ...{ id: "job-01", role: "Developer", organisation: "Fiordo (demo)", location: "Genova" },
  ...{ start: "2021-04", end: null, description: null, highlights: [], skillIds: [4, 3] },
};
const withJob = CV.content && { ...CV.content, experience: [JOB] };
/** Where the headings of the page are, from top to bottom. */
const headings = () =>
  textsOf(page.getByRole("group", { name: t.page }).getByRole("heading", { level: 2 }));

test("the other template is saved, and puts the skills first, in groups", async () => {
  await renderEditor({ ...CV, content: withJob, skills: [onCv(3, 4), onCv(4), onCv(2)] });
  const paper = page.getByRole("group", { name: t.page });
  await expect.element(paper.getByText("TypeScript · React")).toBeVisible();
  expect(headings().slice(0, 2)).toEqual(["Profile", "Experience"]);
  await field("headline").fill("Builds boats");
  await openSettings();
  await page.getByRole("combobox", { name: t.template }).selectOptions(t.compact);
  await expect
    .poll(headings)
    .toEqual([
      ...["Skills", "Languages", "Profile", "Experience", "Projects"],
      ...["Education", "Certifications"],
    ]);
  await expect
    .element(paper.getByText("Frameworks and libraries: TypeScript, React"))
    .toBeVisible();
  await expect.element(field("headline")).toHaveValue("Builds boats");
  await expect
    .poll(outcome)
    .toEqual({ id: "cv-1", template: "compact", text: { headline: "Builds boats" }, skills: {} });
});

test("the skills of a job print under it, on the phone too, unless their line is off", async () => {
  await renderEditor({ ...CV, content: withJob, skills: [onCv(3), onCv(4)] });
  const pages = [t.page, t.reading].map((name) => page.getByRole("group", { name, exact: true }));
  const line = (within: (typeof pages)[number]) => within.getByText("Tech: TypeScript, React");
  for (const one of pages) await expect.element(line(one)).toBeInTheDocument();
  (page.getByRole("button", { name: /^Dates: / }).element() as HTMLElement).focus();
  await expect.element(page.getByText(t.entry.notPrinted)).toBeVisible();
  await openSettings();
  await page.getByRole("checkbox", { name: t.techLine }).click();
  for (const one of pages) await expect.element(line(one)).not.toBeInTheDocument();
  await expect.element(page.getByText(t.entry.notPrintedTags)).toBeVisible();
  await expect
    .poll(outcome)
    .toMatchObject({ templateOptions: { techLine: false, skillYears: false } });
});

test("the years print beside each skill once they are switched on", async () => {
  await renderEditor({ ...CV, language: "it", skills: [onCv(3, 1), onCv(4, 12), onCv(1, 0)] });
  await openSettings();
  await page.getByRole("checkbox", { name: t.skillYears }).click();
  await expect
    .element(
      page
        .getByRole("group", { name: t.page })
        .getByText("TypeScript · 12 anni, React · 1 anno, Accessibilità · meno di 1 anno"),
    )
    .toBeVisible();
  await expect
    .poll(outcome)
    .toMatchObject({ templateOptions: { techLine: true, skillYears: true } });
});

test("axe finds nothing in the Compact template with both trays tried", async () => {
  const content = withJob && { ...withJob, education: [], experience: [JOB] };
  const screen = await renderEditor({ ...CV, template: "compact", content });
  await page.getByRole("button", { name: t.link.add }).click();
  expect((await axe.run(screen.container)).violations).toEqual([]);
  await field("email").click();
  await page.getByRole("button", { name: t.section.education.add }).click();
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

test("the things to check are counted, and each press goes to the next one", async () => {
  const job = {
    ...{ id: "job-01", role: null, organisation: "Fiordo (demo)", location: null },
    ...{ start: null, end: null, description: null, highlights: [], skillIds: [] },
  };
  const content = CV.content && { ...CV.content, experience: [job] };
  await renderEditor({ ...CV, content });
  const count = (number: number) =>
    page.getByRole("button", { name: `${number} thing${number === 1 ? "" : "s"} to check` });
  const said = (text: string) => page.getByRole("status").getByText(text, { exact: true });
  const press = async (number: number) => {
    (count(number).element() as HTMLElement).focus();
    await userEvent.keyboard("{Enter}");
  };
  await press(3);
  await expect.element(field("email")).toHaveFocus();
  await expect.element(said(t.check.contact)).toBeVisible();
  await press(3);
  const role = page.getByRole("textbox", { name: t.section.experience.title });
  await expect.element(role).toHaveFocus();
  await expect.element(said(t.check.experience.title)).toBeVisible();
  await press(3);
  const start = page.getByRole("textbox", { name: t.entry.start });
  await expect.element(start, { message: "its tray opens first" }).toHaveFocus();
  await userEvent.keyboard("2021");
  await expect.element(count(2)).toBeVisible();
  await press(2);
  await expect.element(field("email"), { message: "and round again" }).toHaveFocus();
  await userEvent.keyboard("x");
  await expect.element(said(t.check.contact)).not.toBeInTheDocument();
  await press(1);
  await userEvent.keyboard("Developer");
  await expect.element(page.getByText(/to check$/)).not.toBeInTheDocument();
  await expect
    .poll(outcome, { message: "what is missing stops no save" })
    .toMatchObject({ text: { experience: [{ role: "Developer", start: "2021" }] } });
});

test("the page to read has what the CV says, without fields and without what is empty", async () => {
  const job = {
    ...{ id: "job-01", role: "Developer", organisation: "Fiordo (demo)", location: "Genova" },
    ...{ start: "2021-04", end: null, description: "Boats.\nApps.", highlights: ["Shipped"] },
    skillIds: [],
  };
  const link = { id: "link-01", label: null, url: "https://www.alex.example/" };
  const content = CV.content && {
    ...CV.content,
    basics: { ...CV.content.basics, links: [link] },
    experience: [job, { ...job, id: "job-02", role: null, organisation: null }].map((one, index) =>
      index === 0
        ? one
        : { ...one, location: null, start: null, description: null, highlights: [] },
    ),
  };
  await renderEditor({ ...CV, language: "it", content });
  const reading = page.getByRole("group", { name: t.reading });
  await expect
    .element(reading.getByRole("heading", { name: it.cvs.printWords.experience }))
    .toBeVisible();
  await expect.element(reading.getByText("apr 2021 – in corso · Genova")).toBeVisible();
  await expect
    .element(reading.getByRole("link", { name: "alex.example" }))
    .toHaveAttribute("href", "https://www.alex.example/");
  await expect.element(reading.getByRole("listitem").getByText("Shipped")).toBeVisible();
  await expect
    .element(reading.getByRole("heading", { name: it.cvs.printWords.projects }))
    .not.toBeInTheDocument();
  expect(reading.element().querySelectorAll("textarea, input, button")).toHaveLength(0);
  expect(reading.element().textContent, "the empty job isn't there").not.toContain("…");

  await field("summary").fill("Costruisco barche.");
  await expect.element(reading.getByText("Costruisco barche.")).toBeVisible();
});

test("a CV with nothing in it says so on the page to read", async () => {
  const content = CV.content && {
    ...CV.content,
    basics: { ...CV.content.basics, fullName: null, headline: null },
  };
  await renderEditor({ ...CV, skills: [], content });
  await expect.element(page.getByText(t.readingEmpty)).toBeVisible();
});

test("a CV that can't be read keeps its skills to edit, and offers no text", async () => {
  await renderEditor({ ...CV, content: null });
  await expect.element(field("fullName")).not.toBeInTheDocument();
  await expect.element(page.getByText(/to check$/)).not.toBeInTheDocument();
  await openSettings();
  await expect.element(page.getByRole("checkbox", { name: t.privacy })).not.toBeInTheDocument();
  await years("React").fill("5");
  await expect.poll(outcome).toMatchObject({ skills: { 3: { years: 5 } } });
});

const card = () => page.getByRole("region", { name: t.fit.title });
const list = (name: RegExp) => card().getByRole("list", { name });

test("the figure and both lists follow each skill at once", async () => {
  await renderEditor();
  // React 0.5 and English 0.1 of 1.5.
  await expect
    .element(card().getByRole("status"))
    .toHaveTextContent("40%covers 2 of the top 4 skills");
  await expect.element(card()).toMatchTextContent(/40 jobs since 27 Dec 2026, open to Italy/);
  expect(textsOf(list(/^Missing from this CV/).getByRole("listitem"))).toEqual([
    "TypeScript · 60%",
    "Docker · 30%",
  ]);
  await picker().fill("types");
  await expect
    .element(page.getByRole("listbox").getByRole("option"))
    .toMatchTextContent(/^TypeScript.*in 60% of jobs$/);
  await userEvent.keyboard("{Enter}");
  await expect
    .element(card().getByRole("status"))
    .toHaveTextContent("80%covers 3 of the top 4 skills");
  await remove("React").click();
  await expect.element(card().getByRole("status")).toMatchTextContent(/^47%/);
  expect(textsOf(list(/^Missing from this CV/).getByRole("listitem"))[0]).toBe("React · 50%");
  expect(readMarket).not.toHaveBeenCalled();
});

test("skills go by demand, then by name, and say how often they are asked for", async () => {
  const screen = await renderEditor({ ...CV, skills: [onCv(1), onCv(3), onCv(4)] });
  const names = page.getByRole("button", { name: /^Remove / });
  expect(textsOf(names)).toEqual(["Remove TypeScript", "Remove React", "Remove Accessibility"]);
  await expect.element(row("React")).toMatchTextContent(/Asked in 50%top 30/);
  await expect.element(row("Accessibility").getByText(t.fit.rare)).toBeVisible();
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

const TOO_FEW: MarketFit = {
  status: "insufficient",
  role: { ...ROLE, jobs: 9 },
  minimum: 30,
  enoughIn: [{ remote: false, italy: false }],
};

test("too few jobs say so, with another scope and another role at hand", async () => {
  const screen = await renderEditor(CV, "en", TOO_FEW);
  await expect.element(card()).toMatchTextContent(/only 9 jobs, open to Italy/);
  await expect.element(card().getByText(/%/)).not.toBeInTheDocument();
  expect((await axe.run(screen.container)).violations).toEqual([]);
  await card().getByRole("button", { name: "Show every location" }).click();
  await expect.element(card().getByRole("status")).toMatchTextContent(/^40%/);
  const everywhere = { remote: false, italy: false };
  expect(readMarket).toHaveBeenCalledWith({ id: "cv-1", scope: everywhere });
  expect(server.saveScope).toHaveBeenCalledWith(everywhere);
});

test("a role picked in the card is saved first, and its market read after that", async () => {
  await renderEditor({ ...CV, targetRoleId: null, role: null }, "it", { status: "no_role" });
  await expect.element(page.getByText(it.cvs.fit.noRole)).toBeVisible();
  readMarket.mockImplementation(() => {
    expect(saves()).toEqual([{ id: "cv-1", targetRoleId: 7 }]);
    return Promise.resolve({ ok: true, value: MARKET });
  });
  await page.getByRole("combobox", { name: it.cvs.fit.pickRole }).selectOptions("7");
  await expect.element(page.getByText(/copre 2 delle 4/)).toBeVisible();
  expect(readMarket).toHaveBeenCalledTimes(1);
});

test("a market that can't be read says so, and can be asked for again", async () => {
  await renderEditor();
  readMarket.mockRejectedValueOnce(new Error("offline"));
  await card().getByRole("button", { name: en.jobs.remote }).click();
  await expect.element(card().getByRole("alert").getByText(t.fit.failed)).toBeVisible();
  await card().getByRole("button", { name: t.fit.retry }).click();
  await expect.element(card().getByRole("status")).toMatchTextContent(/^40%/);
  expect(readMarket).toHaveBeenLastCalledWith({ id: "cv-1", scope: { remote: true, italy: true } });
});

/** Four years with React, half of them in two places at once, and a project. */
const job = (id: string, role: string, start: string, end: string, skillIds: number[]) => ({
  ...{ id, role, organisation: "Fiordo (demo)", location: null, start, end },
  ...{ description: null, highlights: [], skillIds },
});
const TAGGED: Cv = {
  ...CV,
  skills: [onCv(3), onCv(2)],
  content: CV.content && {
    ...CV.content,
    experience: [
      job("job-01", "Lead", "2019-01", "2021-12", [3]),
      job("job-02", "Junior", "2018-01", "2019-12", [3]),
    ],
    projects: [
      {
        ...{ id: "project-01", name: "Tide tables", role: null, url: null, start: "2020" },
        ...{ end: "2020", description: null, highlights: [], skillIds: [3] },
      },
    ],
  },
};
const openEntry = async (title: string) => {
  const found = page.getByRole("group", { name: title, exact: true });
  (found.getByRole("textbox").first().element() as HTMLElement).focus();
  return found.getByRole("group", { name: t.tags.title });
};
const tagPicker = () => page.getByRole("combobox", { name: t.picker.tagLabel });
const untag = (skill: string) =>
  page.getByRole("button", { name: t.tags.remove.replace("{skill}", skill) });
/** Its remove button also says how many tags go with it. */
const row = (name: string) =>
  page
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: new RegExp(`^Remove ${name}`) }) });

test("a job is tagged with a skill, and a new one gets onto the CV too", async () => {
  const screen = await renderEditor(TAGGED);
  const tags = await openEntry("Lead · Fiordo (demo)");
  await expect.element(tags.getByText("1 of 3")).toBeVisible();
  (tagPicker().element() as HTMLElement).focus();
  await userEvent.keyboard("engl");
  await expect
    .element(tags.getByRole("option"), { message: "no language" })
    .not.toBeInTheDocument();
  await tagPicker().fill("rea");
  await expect.element(tags.getByRole("option")).toMatchTextContent(/added here$/);
  await userEvent.keyboard("{Enter}");
  await tagPicker().fill("typ");
  await userEvent.keyboard("{Enter}");
  await expect.element(untag("TypeScript")).toBeVisible();
  await expect.element(tagPicker()).toHaveFocus();
  await expect
    .element(row("TypeScript").getByText("used in 1 role", { exact: true }))
    .toBeVisible();
  await expect.poll(outcome).toMatchObject({
    skills: { 4: { skillId: 4, years: null, level: null } },
    text: {
      experience: [
        { id: "job-01", skillIds: [3, 4] },
        { id: "job-02", skillIds: [3] },
      ],
    },
  });
  expect((await axe.run(screen.container)).violations).toEqual([]);

  await tagPicker().fill("acc");
  await userEvent.keyboard("{Enter}");
  await expect.element(tags.getByText(t.tags.full.replace("{max, number}", "3"))).toBeVisible();
  (untag("TypeScript").element() as HTMLElement).focus();
  await userEvent.keyboard("{Enter}");
  await expect.element(untag("Accessibility")).toHaveFocus();
  await expect.element(years("TypeScript"), { message: "it stays on the CV" }).toBeVisible();
  await expect.element(row("TypeScript").getByText(t.use.none)).toBeVisible();
});

test("a skill that goes takes its tags along, and Undo of a job doesn't bring it back", async () => {
  await renderEditor(TAGGED);
  await openEntry("Lead · Fiordo (demo)");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const press = async (name: string) => {
    (button(name).element() as HTMLElement).focus();
    await userEvent.keyboard("{Enter}");
  };
  await press(t.entry.remove);
  await expect.element(row("React").getByText("used in 1 role, 1 project")).toBeVisible();
  await press(t.entry.undo);
  await expect.element(row("React").getByText("used in 2 roles, 1 project")).toBeVisible();
  await expect.element(untag("React"), { message: "its tags are back" }).toBeVisible();
  await expect
    .poll(outcome)
    .toMatchObject({ text: { experience: [{ id: "job-01", skillIds: [3] }, { id: "job-02" }] } });

  await press(t.entry.remove);
  await press("Remove React. It also goes from 2 entries.");
  await press(t.entry.undo);
  await expect.element(untag("React")).not.toBeInTheDocument();
  await expect.poll(outcome).toMatchObject({
    skills: { 3: null },
    text: {
      experience: [
        { id: "job-01", skillIds: [] },
        { id: "job-02", skillIds: [] },
      ],
      projects: [{ id: "project-01", skillIds: [] }],
    },
  });
});

test("years are suggested from the dates, and only a press fills them in", async () => {
  await renderEditor(TAGGED);
  const suggestion = page.getByRole("button", { name: "Suggest 4 y · from 2 roles" });
  await expect.element(suggestion).toBeVisible();
  await expect.element(years("React")).toHaveValue("");
  expect(save).not.toHaveBeenCalled();
  (suggestion.element() as HTMLElement).focus();
  await userEvent.keyboard("{Enter}");
  await expect.element(years("React")).toHaveValue("4");
  await expect.element(years("React")).toHaveFocus();
  await expect.element(suggestion).not.toBeInTheDocument();
  await expect.element(page.getByText("Your dates say 4 y")).not.toBeInTheDocument();
  await years("React").fill("9");
  await expect.element(years("React")).toHaveAccessibleDescription("Your dates say 4 y");
  await expect.poll(outcome).toEqual({
    ...{ id: "cv-1", skills: { 3: { skillId: 3, years: 9, level: null } } },
  });
});

test("where a skill was used is said in Italian too", async () => {
  await renderEditor(TAGGED, "it");
  await expect.element(page.getByText("usata in 2 ruoli, 1 progetto")).toBeVisible();
  await expect
    .element(page.getByRole("button", { name: "Suggerisci 4 anni · da 2 ruoli" }))
    .toBeVisible();
});

test("a full CV offers only its own skills as tags", async () => {
  const skills = Array.from({ length: 79 }, (_, index) => ({
    ...onCv(3),
    skillId: index + 10,
    label: { en: `Skill ${index}`, it: `Skill ${index}` },
  }));
  await renderEditor({ ...TAGGED, skills: [onCv(3), ...skills] });
  const tags = await openEntry("Tide tables");
  await expect.element(tags.getByText(t.tags.cvFull)).toBeVisible();
  await tagPicker().fill("typ");
  await expect.element(tags.getByRole("option")).toHaveAttribute("aria-disabled", "true");
});

const COPY: Cv = {
  ...CV,
  ...{ id: "cv-2", language: "it", isActive: false, needsTranslation: true },
  clonedFrom: { id: "cv-1", name: "Frontend" },
};
/** Without the styles both are there, and the page moves under a mouse, so it is pressed by key. */
const duplicateButton = () =>
  page.getByRole("button", { name: `${t.duplicate}: Frontend` }).first();
const notice = () => page.getByText("Text copied from “Frontend”. Translate it into Italian.");

test("the translate notice goes away when the server says that the text was edited", async () => {
  await renderEditor(COPY);
  await expect.element(notice()).toBeVisible();
  await years("React").fill("7");
  await vi.waitFor(() => {
    expect(save).toHaveBeenCalledTimes(1);
  });
  await expect.element(notice()).toBeVisible();
  save.mockResolvedValue({ ok: true, value: { needsTranslation: false } });
  await field("fullName").fill("Alessandra Rossi");
  await expect.element(notice()).not.toBeInTheDocument();
});

test("the translate notice can be dismissed, which is saved", async () => {
  await renderEditor(COPY);
  await page.getByRole("button", { name: t.dismiss }).click();
  await expect.element(notice()).not.toBeInTheDocument();
  await vi.waitFor(() => {
    expect(save).toHaveBeenCalledWith({ id: "cv-2", needsTranslation: false });
  });
});

test("Duplicate saves what is still unsaved first, and copies the CV as it is now", async () => {
  server.duplicateCv.mockResolvedValue({
    ok: true,
    value: { id: "cv-9", name: "Mine", isActive: false },
  });
  await renderEditor();
  await field("fullName").fill("Alessandra Rossi");
  duplicateButton().element().focus();
  await userEvent.keyboard("{Enter}");
  const dialog = page.getByRole("dialog", { name: t.duplicateTitle });
  const name = dialog.getByRole("textbox", { name: t.name });
  await expect.element(name).toHaveValue("Frontend (copy)");
  await expect.element(name).toHaveFocus();
  await name.fill("Mine");
  await dialog.getByRole("radio", { name: t.italian }).click();
  await dialog.getByRole("button", { name: t.duplicate }).click();
  await vi.waitFor(() => {
    expect(router.push).toHaveBeenCalledWith("/cvs/cv-9");
  });
  expect(server.duplicateCv).toHaveBeenCalledWith({
    ...{ id: "cv-1", name: "Mine", language: "it", targetRoleId: 7 },
  });
  const [savedAt = 0] = save.mock.invocationCallOrder;
  expect(savedAt).toBeLessThan(server.duplicateCv.mock.invocationCallOrder[0] ?? 0);
  // The router is a fake, so the page never changes and the dialog stays open over the message.
  const makeActive = page.getByRole("button", { name: t.makeActive, includeHidden: true });
  (makeActive.element() as HTMLButtonElement).click();
  expect(server.makeCvActive).toHaveBeenCalledWith({ id: "cv-9" });
});

test("Duplicate doesn't copy a CV whose last changes can't be saved", async () => {
  await renderEditor();
  await field("email").fill("half an address");
  duplicateButton().element().focus();
  await userEvent.keyboard("{Enter}");
  const dialog = page.getByRole("dialog", { name: t.duplicateTitle });
  await dialog.getByRole("button", { name: t.duplicate }).click();
  await expect.element(dialog.getByText(t.copyUnsaved)).toBeVisible();
  expect(server.duplicateCv).not.toHaveBeenCalled();
});
