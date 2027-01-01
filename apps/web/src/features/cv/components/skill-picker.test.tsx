import type { SkillOption } from "@jobdash/core";
import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import en from "../../../../messages/en.json";
import { SkillPicker } from "./skill-picker";

const option = (
  id: number,
  label: string,
  italian = label,
  aliases: string[] = [],
): SkillOption => ({
  id,
  label: { en: label, it: italian },
  aliases,
  category: "tool",
  isLanguage: false,
});
const OPTIONS = [
  option(1, "Accessibility", "Accessibilità", ["a11y"]),
  option(2, "C"),
  option(3, "C#"),
  option(4, "Java"),
  option(5, "JavaScript", "JavaScript", ["JS"]),
  option(6, "Kubernetes", "Kubernetes", ["k8s"]),
  option(7, "Node.js"),
  option(8, "React"),
];

/** The picker as the form uses it: what is added is on the CV from then on. */
function Form({ language = "en" as "en" | "it", start = [] as number[] }) {
  const [onCv, setOnCv] = useState(start);
  return (
    <NextIntlClientProvider locale="en" messages={{ cvs: en.cvs }}>
      <SkillPicker
        options={OPTIONS}
        language={language}
        picked={new Set(onCv)}
        onAdd={(id) => {
          setOnCv([...onCv, id]);
        }}
      />
      <output>{onCv.join(" ")}</output>
      <button type="button">After</button>
    </NextIntlClientProvider>
  );
}
const box = () => page.getByRole("combobox", { name: en.cvs.picker.label });
const labels = () =>
  page
    .getByRole("option")
    .elements()
    .map((element) => element.querySelector("b")?.textContent);

test("skills are added by keyboard, one after another, without leaving the field", async () => {
  await render(<Form />);
  await box().click();
  await userEvent.keyboard("jav");
  await expect.poll(labels).toEqual(["Java", "JavaScript"]);
  await userEvent.keyboard("{ArrowDown}{Enter}");
  await expect.element(box()).toHaveValue("");
  await expect.element(box()).toHaveFocus();
  await userEvent.keyboard("rea{Enter}");
  await expect.element(page.getByRole("status").first()).toHaveTextContent("React added");
  await expect.element(page.getByText("5 8", { exact: true })).toBeInTheDocument();
  await expect.element(box()).toHaveFocus();
});

test("a tap adds a skill and leaves the focus in the field", async () => {
  await render(<Form />);
  await box().fill("react");
  await page.getByRole("option", { name: "React" }).click();
  await expect.element(page.getByText("8", { exact: true })).toBeInTheDocument();
  await expect.element(box()).toHaveFocus();
});

test.each([
  ["accessibilit", ["Accessibility"]],
  ["ACCESSIBILITÀ", ["Accessibility"]],
  ["k8s", ["Kubernetes"]],
  ["nodejs", ["Node.js"]],
  ["node js", ["Node.js"]],
  ["js", ["JavaScript", "Node.js"]],
  ["c#", ["C#"]],
  ["c", ["C", "C#"]],
])("%s finds %j", async (typed, expected) => {
  await render(<Form />);
  await box().fill(typed);
  await expect.poll(labels).toEqual(expected);
});

test("an option is named in the CV's language, with its other name beside it", async () => {
  await render(<Form language="it" />);
  await box().fill("a11y");
  await expect.poll(labels).toEqual(["Accessibilità"]);
  await expect.element(page.getByRole("option")).toHaveTextContent("Accessibilità Accessibility");
});

test("a skill that is on the CV says so, and isn't added again", async () => {
  await render(<Form start={[8]} />);
  await box().fill("react");
  await expect.element(page.getByRole("option")).toHaveTextContent(`React ${en.cvs.picker.onCv}`);
  await expect.element(page.getByRole("option")).toHaveAttribute("aria-disabled", "true");
  await userEvent.keyboard("{Enter}");
  await expect.element(page.getByText("8", { exact: true })).toBeInTheDocument();
});

test("on a phone held sideways the field moves to the top, and the list ends above the keyboard", async () => {
  await page.viewport(863, 360);
  const aboveKeyboard = 112; // The field is at 0 here, and a real phone left 102 with it at 8.
  vi.spyOn(VisualViewport.prototype, "height", "get").mockReturnValue(aboveKeyboard);
  await render(
    <div style={{ paddingBlock: 800 }}>
      <Form />
    </div>,
  );
  await box().fill("a");
  await expect.element(page.getByRole("option").first()).toBeVisible();
  await expect.poll(() => box().element().getBoundingClientRect().top).toBeLessThan(24);
  const list = page.getByRole("listbox").element();
  await expect.poll(() => list.getBoundingClientRect().bottom).toBeLessThanOrEqual(aboveKeyboard);
  vi.restoreAllMocks();
  await page.viewport(1280, 800);
});

test("without a match it says why, and Escape or leaving closes the list", async () => {
  const screen = await render(<Form />);
  await box().fill("zzz");
  await expect.element(page.getByText(/No skill called “zzz”/)).toBeVisible();
  await box().fill("rea");
  expect((await axe.run(screen.container)).violations).toEqual([]);
  await expect.element(box()).toHaveAttribute("aria-expanded", "true");
  await userEvent.keyboard("{Escape}");
  await expect.element(box()).toHaveAttribute("aria-expanded", "false");
  await expect.element(box()).toHaveValue("rea");
  await userEvent.keyboard("{ArrowDown}");
  await expect.element(page.getByRole("option")).toBeVisible();
  await userEvent.tab();
  await expect.element(page.getByRole("option")).not.toBeInTheDocument();
});
