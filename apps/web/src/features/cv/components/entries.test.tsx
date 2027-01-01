import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { useRef, useState } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { ToastProvider } from "@/ui/toast";
import en from "../../../../messages/en.json";
import { readEntries, toSaved, type Entry } from "../entries";
import { Entries } from "./entries";

const LIMITS = {
  title: 120,
  location: 100,
  long: 1500,
  url: 500,
  highlight: 300,
  highlights: 8,
  tags: 3,
  count: { experience: 4, projects: 4, education: 4, certifications: 4 },
};
const saved = (id: string, role: string, start: string, end: string | null) => ({
  id,
  role,
  organisation: "Fiordo",
  location: null,
  start,
  end,
  description: null,
  highlights: [],
  skillIds: [] as number[],
});
const JOBS = [
  saved("job-01", "Junior", "2017", "2019"),
  saved("job-02", "Senior", "2019", "2022-05"),
  saved("job-03", "Lead", "2022-06", null),
];

const onSave = vi.fn<(jobs: ReturnType<typeof toSaved<"experience">>) => void>();
beforeEach(() => {
  vi.clearAllMocks();
});

function Harness({ first }: { first: Entry[] }) {
  const [jobs, setJobs] = useState(first);
  const [selected, setSelected] = useState<string | null>(null);
  const latest = useRef(jobs);
  return (
    <Entries
      template="letter"
      tagsOf={null}
      section="experience"
      entries={jobs}
      selected={selected}
      onSelect={setSelected}
      change={(update) => {
        latest.current = update(latest.current);
        setJobs(latest.current);
        onSave(toSaved("experience", latest.current));
      }}
      language="en"
      words={en.cvs.printWords}
      limits={LIMITS}
      tags={{
        ...{ options: [], skills: [], onCv: new Set(), isCvFull: false, asked: null },
        ...{ language: "en", onNewSkill: () => undefined },
      }}
      onTyping={() => undefined}
    />
  );
}
const renderJobs = (jobs = JOBS) =>
  render(
    <NextIntlClientProvider locale="en" messages={{ cvs: en.cvs }}>
      <ToastProvider dismiss="Dismiss">
        <Harness first={readEntries("experience", jobs)} />
      </ToastProvider>
    </NextIntlClientProvider>,
  );

const { entry: t, section } = en.cvs;
const words = section.experience;
const fill = (text: string, title: string) => text.replace("{entry}", title);
const entry = (title: string) =>
  page.getByRole("group", { name: `${title} · Fiordo`, exact: true });
const role = (title: string) =>
  entry(title).getByRole("textbox", { name: words.title, exact: true });
const up = (title: string) => page.getByRole("button", { name: fill(t.up, `${title} · Fiordo`) });
const start = () => page.getByRole("textbox", { name: t.start });
const end = () => page.getByRole("textbox", { name: t.end });
const lastSave = () => onSave.mock.calls.at(-1)?.[0] ?? [];
const order = () => lastSave().map((job) => job.role);

test("a new job starts at its role, and its tray is open", async () => {
  await renderJobs([]);
  await page.getByRole("button", { name: words.add }).click();
  await userEvent.keyboard("Developer");
  const field = page.getByRole("textbox", { name: words.title, exact: true });
  await expect.element(field).toHaveFocus();
  await expect.element(field).toHaveValue("Developer");
  await start().fill("2021-04");
  await expect.element(page.getByRole("button", { name: /Apr 2021 – present/ })).toBeVisible();
  expect(lastSave()).toMatchObject([{ role: "Developer", start: "2021-04", end: null }]);
});

test("the dates on the page open the tray at the start", async () => {
  await renderJobs();
  await entry("Senior")
    .getByRole("button", { name: /May 2022/ })
    .click();
  await expect.element(start()).toHaveFocus();
  await expect.element(start()).toHaveValue("2019");
});

test("a job moves by the arrows and by Alt with an arrow key, and keeps the focus", async () => {
  await renderJobs();
  await role("Lead").click();
  await up("Lead").click();
  await expect.element(up("Lead")).toHaveFocus();
  await expect.element(page.getByText("Moved to position 2 of 3.")).toBeInTheDocument();
  await up("Lead").click();
  await expect.element(up("Lead")).toHaveFocus();
  await expect.element(up("Lead")).toHaveAttribute("aria-disabled", "true");
  expect(order()).toEqual(["Lead", "Junior", "Senior"]);
  await role("Lead").click();
  await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");
  await expect.element(role("Lead")).toHaveFocus();
  expect(order()).toEqual(["Junior", "Lead", "Senior"]);
  await page.getByRole("button", { name: t.sort }).click();
  expect(order()).toEqual(["Lead", "Senior", "Junior"]);
});

test("a removed job hands the focus on, and Undo brings it back to its place", async () => {
  await renderJobs();
  await role("Senior").click();
  await page.getByRole("button", { name: t.remove, exact: true }).click();
  await expect.element(role("Lead")).toHaveFocus();
  expect(order()).toEqual(["Junior", "Lead"]);
  await role("Junior").fill("Trainee");
  await page.getByRole("button", { name: t.undo }).click();
  await expect.element(role("Senior")).toHaveFocus();
  expect(order(), "what was typed meanwhile stays").toEqual(["Trainee", "Senior", "Lead"]);
});

test("after the last job is removed, the focus is on the button that adds one", async () => {
  await renderJobs(JOBS.slice(0, 1));
  await role("Junior").click();
  await page.getByRole("button", { name: t.remove, exact: true }).click();
  await expect.element(page.getByRole("button", { name: words.add })).toHaveFocus();
});

test("a date that is wrong isn't saved, and says why once the field is left", async () => {
  await renderJobs();
  await role("Lead").click();
  await start().fill("20");
  await expect.element(page.getByText(t.problem.start)).not.toBeInTheDocument();
  await userEvent.keyboard("{Tab}");
  await expect.element(page.getByText(t.problem.start)).toBeVisible();
  await expect.element(start()).toHaveAttribute("aria-invalid", "true");
  expect(lastSave()[2]).toMatchObject({ start: "2022-06", end: null });
  await start().fill("2023");
  await page.getByRole("checkbox", { name: words.ongoing }).click();
  await expect.element(end()).toHaveFocus();
  await userEvent.keyboard("{Tab}");
  await expect
    .element(page.getByText(t.problem.endMissing.replace("{ongoing}", words.ongoing)))
    .toBeVisible();
  expect(lastSave()[2], "still as it was, not half of it").toMatchObject({
    start: "2023",
    end: null,
  });
  await end().fill("2024-02");
  expect(lastSave()[2]).toMatchObject({ start: "2023", end: "2024-02" });
  await page.getByRole("checkbox", { name: words.ongoing }).click();
  expect(lastSave()[2]).toMatchObject({ start: "2023", end: null });
});

test("Enter adds a highlight after this one, and Backspace takes an empty one away", async () => {
  await renderJobs();
  await role("Lead").click();
  await page.getByRole("button", { name: t.addHighlight }).click();
  await userEvent.keyboard("One{Enter}Three");
  const line = (number: number) =>
    page.getByRole("textbox", { name: t.highlight.replace("{number, number}", String(number)) });
  await line(1).click();
  await userEvent.keyboard("{End}{Enter}{Backspace}");
  await expect.element(line(1)).toHaveFocus();
  expect(lastSave()[2]?.highlights).toEqual(["One", "Three"]);
});

test("a full CV says so instead of offering another job", async () => {
  await renderJobs([...JOBS, saved("job-04", "Fourth", "2023", null)]);
  await expect.element(page.getByText(words.full.replace("{max, number}", "4"))).toBeVisible();
  await expect.element(page.getByRole("button", { name: words.add })).not.toBeInTheDocument();
});

test("axe finds nothing with a tray open", async () => {
  const screen = await renderJobs();
  await role("Lead").click();
  await expect.element(start()).toBeVisible();
  expect((await axe.run(screen.container)).violations).toEqual([]);
});
