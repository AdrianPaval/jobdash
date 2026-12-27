import axe from "axe-core";
import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { userEvent } from "vitest/browser";
import { ToggleGroup, ToggleGroupItem } from "./toggle-group";

const languages = (onValueChange: (value: string) => void) => (
  <ToggleGroup label="Language" value="en" onValueChange={onValueChange}>
    <ToggleGroupItem value="en">EN</ToggleGroupItem>
    <ToggleGroupItem value="it">IT</ToggleGroupItem>
  </ToggleGroup>
);

test("one tab stop on the current choice, arrows move, Space chooses", async () => {
  const onValueChange = vi.fn();
  const screen = await render(languages(onValueChange));
  await userEvent.keyboard("{Tab}");
  await expect.element(screen.getByRole("radio", { name: "EN" })).toHaveFocus();
  await userEvent.keyboard("{ArrowRight}");
  await expect.element(screen.getByRole("radio", { name: "IT" })).toHaveFocus();
  expect(onValueChange).not.toHaveBeenCalled();
  await userEvent.keyboard(" ");
  expect(onValueChange.mock.calls).toEqual([["it"]]);
});

test("choosing the current choice again doesn't clear it", async () => {
  const onValueChange = vi.fn();
  const screen = await render(languages(onValueChange));
  await screen.getByRole("radio", { name: "EN" }).click();
  expect(onValueChange).not.toHaveBeenCalled();
  await expect.element(screen.getByRole("radio", { name: "EN" })).toBeChecked();
});

test("is a named group, without accessibility errors", async () => {
  const screen = await render(languages(vi.fn()));
  await expect.element(screen.getByRole("radiogroup", { name: "Language" })).toBeVisible();
  expect((await axe.run(screen.container)).violations).toEqual([]);
});
