import axe from "axe-core";
import { expect, test } from "vitest";
import { render } from "vitest-browser-react";
import { userEvent } from "vitest/browser";
import { Tooltip } from "./tooltip";

const link = (
  <Tooltip text="Search">
    <a href="#search">
      <span aria-hidden>S</span>
      <span style={{ position: "absolute", clipPath: "inset(50%)" }}>Search</span>
    </a>
  </Tooltip>
);

test("opens on keyboard focus, and Escape closes it without moving the focus", async () => {
  const screen = await render(link);
  await userEvent.keyboard("{Tab}");
  await expect.element(screen.getByRole("tooltip")).toHaveTextContent("Search");
  await userEvent.keyboard("{Escape}");
  await expect.element(screen.getByRole("tooltip")).not.toBeInTheDocument();
  await expect.element(screen.getByRole("link", { name: "Search" })).toHaveFocus();
});

test("doesn't make a screen reader say the name twice, and has no accessibility errors", async () => {
  const screen = await render(link);
  await userEvent.keyboard("{Tab}");
  await expect.element(screen.getByRole("tooltip")).toBeInTheDocument();
  await expect
    .element(screen.getByRole("link", { name: "Search" }))
    .toHaveAccessibleDescription("");
  expect((await axe.run(screen.container)).violations).toEqual([]);
});
