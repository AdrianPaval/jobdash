import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { expect, test } from "vitest";
import { render } from "vitest-browser-react";
import en from "../../../../messages/en.json";
import it from "../../../../messages/it.json";
import { MarketFitCard } from "./market-fit-card";

const CV = { cvId: "cv-1", name: "Demo CV", targetRoleId: 1 };
/** Every third one is on the CV. The first has the most demand. */
const SKILLS = Array.from({ length: 12 }, (_, n) => ({
  id: n + 1,
  label: { en: `Skill ${n + 1}`, it: `Competenza ${n + 1}` },
  demand: 0.6 - n / 100,
  share: 0.6 - n / 100,
  required: { status: "insufficient", n: 0 } as const,
  isOnCv: n % 3 === 0,
}));

test("it shows the figure and the six most requested gaps, among the skills that count", async () => {
  const screen = await render(
    <NextIntlClientProvider locale="en" messages={{ insights: en.insights }}>
      <MarketFitCard cv={CV} fit={{ percent: 34, covered: 4, of: 11 }} skills={SKILLS} />
    </NextIntlClientProvider>,
  );
  const card = screen.getByRole("region", { name: "Market fit" });
  await expect.element(card.getByText("34%", { exact: true })).toBeVisible();
  await expect.element(card.getByText("covers 4 of the top 11 skills")).toBeVisible();
  const gaps = card.getByRole("list", { name: "Missing from this CV" }).getByRole("listitem");
  expect(gaps.elements().map((one) => one.textContent)).toEqual([
    ...["Skill 2 · 59%", "Skill 3 · 58%", "Skill 5 · 56%"],
    ...["Skill 6 · 55%", "Skill 8 · 53%", "Skill 9 · 52%"],
    "+1 more",
  ]);
  await expect
    .element(card.getByRole("link", { name: "Open Demo CV" }))
    .toHaveAttribute("href", "/cvs/cv-1");
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

test("a CV that has them all shows no gaps", async () => {
  const skills = SKILLS.map((skill) => ({ ...skill, isOnCv: true }));
  const screen = await render(
    <NextIntlClientProvider locale="it" messages={{ insights: it.insights }}>
      <MarketFitCard cv={CV} fit={{ percent: 100, covered: 12, of: 12 }} skills={skills} />
    </NextIntlClientProvider>,
  );
  await expect.element(screen.getByText("100%")).toBeVisible();
  await expect.element(screen.getByText(/copre 12 delle 12/)).toBeVisible();
  await expect.element(screen.getByRole("list")).not.toBeInTheDocument();
});
