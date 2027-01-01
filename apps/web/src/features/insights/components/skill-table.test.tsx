import type { Changes, MarketSkill } from "@jobdash/core";
import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import messages from "../../../../messages/en.json";
import { SkillTable } from "./skill-table";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const skill = (id: number, required: MarketSkill["required"]): MarketSkill => ({
  id,
  label: { en: `Skill ${id}`, it: `Skill ${id}` },
  demand: 0.42,
  share: 0.42,
  required,
  isOnCv: false,
});
const WAITING: Changes = { from: "2027-03-27" };
const show = (
  skills: MarketSkill[],
  isRequiredKnown: boolean,
  counted?: number,
  { changes = WAITING, open = null }: { changes?: Changes; open?: number | null } = {},
) =>
  render(
    <NextIntlClientProvider locale="en" messages={{ insights: messages.insights }}>
      <SkillTable
        title="Skills"
        skills={skills}
        counted={counted}
        isRequiredKnown={isRequiredKnown}
        changes={changes}
        market={{ remote: true, italy: true, roleId: 7, skillId: open }}
        trend={<p>The trend</p>}
      />
    </NextIntlClientProvider>,
  );

test("the required share has a column once any job tells, and says where too few do", async () => {
  const skills = [
    skill(1, { status: "ok", value: 0.75, n: 40 }),
    skill(2, { status: "insufficient", n: 9 }),
  ];
  const screen = await show(skills, true);
  const row = (name: string) => screen.getByRole("row", { name });
  await expect.element(row("1 Skill 1 42% 75% no data")).toBeVisible();
  await expect.element(row("2 Skill 2 42% n = 9, too few to show no data")).toBeVisible();
  await expect.element(screen.getByText("too few to split")).toBeVisible();
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

test("a skill that no job requires has a bar in one piece", async () => {
  const skills = [
    skill(1, { status: "ok", value: 0.5, n: 40 }),
    skill(2, { status: "ok", value: 0, n: 40 }),
  ];
  const screen = await show(skills, true);
  const partsOf = (name: string) =>
    screen.getByRole("row", { name }).element().querySelectorAll("td [style]");
  expect(partsOf("1 Skill 1 42% 50% no data")).toHaveLength(2);
  expect(partsOf("2 Skill 2 42% 0% no data")).toHaveLength(1);
});

test("while no job tells, nothing is said about required", async () => {
  const screen = await show([skill(1, { status: "insufficient", n: 0 })], false);
  await expect.element(screen.getByRole("row", { name: "1 Skill 1 42% no data" })).toBeVisible();
  expect(screen.container.textContent).not.toMatch(/required|too few/i);
});

test("for the CV's role each skill says whether it is on it, and a line ends those that count", async () => {
  const unknown = { status: "insufficient", n: 0 } as const;
  const skills = [{ ...skill(1, unknown), isOnCv: true }, skill(2, unknown), skill(3, unknown)];
  const screen = await show(skills, false, 2);
  const rows = screen.getByRole("row").elements();
  expect(rows.slice(1).map((row) => row.textContent)).toEqual([
    "1Skill 1, on your CV42%–no data",
    "2Skill 2, missing42%–no data",
    "Market fit counts the skills above this line",
    "3Skill 3, missing42%–no data",
  ]);
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

const thin = { status: "insufficient", n: 0 } as const;

test("the change in 90 days is an arrow and points, and says from when until there is one", async () => {
  const skills = [1, 2, 3, 4].map((id) => skill(id, thin));
  const of = {
    1: { status: "ok", value: 0.034 },
    2: { status: "ok", value: -0.12 },
    3: { status: "ok", value: 0.001 },
    4: { status: "unranked" },
  } as const;
  const screen = await show(skills, false, undefined, { changes: { from: null, of } });
  const cells = [...screen.container.querySelectorAll("tbody td:last-child")];
  expect(cells.map((cell) => cell.textContent)).toEqual([
    "↑ +3 pts",
    "↓ −12 pts",
    "– 0 pts",
    "–no data",
  ]);
  await screen.unmount();
  const early = await show(skills, false);
  await expect.element(early.getByRole("columnheader", { name: "Δ from 27 Mar" })).toBeVisible();
});

test("a skill opens its trend through the address, and closes it again", async () => {
  const skills = [skill(1, thin), skill(2, thin)];
  const screen = await show(skills, false);
  const second = screen.getByRole("button", { name: "Skill 2" });
  await expect.element(second).toHaveAttribute("aria-expanded", "false");
  await second.click();
  expect(router.replace).toHaveBeenLastCalledWith("/insights?role=7&scope=remote-italy&skill=2", {
    scroll: false,
  });
  await screen.unmount();

  const open = await show(skills, false, undefined, { open: 2 });
  await expect.element(open.getByText("The trend")).toBeVisible();
  const button = open.getByRole("button", { name: "Skill 2" });
  await expect.element(button).toHaveAttribute("aria-expanded", "true");
  expect((await axe.run(open.container)).violations).toEqual([]);
  await button.click();
  expect(router.replace).toHaveBeenLastCalledWith("/insights?role=7&scope=remote-italy", {
    scroll: false,
  });
});

test("a skill far down the list is there when the address opens it", async () => {
  const skills = Array.from({ length: 20 }, (_, n) => skill(n + 1, thin));
  const screen = await show(skills, false, undefined, { open: 18 });
  await expect.element(screen.getByText("The trend")).toBeVisible();
});
