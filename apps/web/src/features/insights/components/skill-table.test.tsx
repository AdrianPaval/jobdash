import type { MarketSkill } from "@jobdash/core";
import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { expect, test } from "vitest";
import { render } from "vitest-browser-react";
import messages from "../../../../messages/en.json";
import { SkillTable } from "./skill-table";

const skill = (id: number, required: MarketSkill["required"]): MarketSkill => ({
  id,
  label: { en: `Skill ${id}`, it: `Skill ${id}` },
  share: 0.42,
  required,
});
const show = (skills: MarketSkill[], isRequiredKnown: boolean) =>
  render(
    <NextIntlClientProvider locale="en" messages={{ insights: messages.insights }}>
      <SkillTable title="Skills" skills={skills} isRequiredKnown={isRequiredKnown} />
    </NextIntlClientProvider>,
  );

test("the required share has a column once any job tells, and says where too few do", async () => {
  const skills = [
    skill(1, { status: "ok", value: 0.75, n: 40 }),
    skill(2, { status: "insufficient", n: 9 }),
  ];
  const screen = await show(skills, true);
  const row = (name: string) => screen.getByRole("row", { name });
  await expect.element(row("1 Skill 1 42% 75%")).toBeVisible();
  await expect.element(row("2 Skill 2 42% n = 9, too few to show")).toBeVisible();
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
  expect(partsOf("1 Skill 1 42% 50%")).toHaveLength(2);
  expect(partsOf("2 Skill 2 42% 0%")).toHaveLength(1);
});

test("while no job tells, nothing is said about required", async () => {
  const screen = await show([skill(1, { status: "insufficient", n: 0 })], false);
  await expect.element(screen.getByRole("row", { name: "1 Skill 1 42%" })).toBeVisible();
  expect(screen.container.textContent).not.toMatch(/required|too few/i);
});
