import axe from "axe-core";
import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { userEvent } from "vitest/browser";
import { Toggle } from "./toggle";

test("says whether it is pressed, and is pressed by mouse and by keyboard", async () => {
  const onClick = vi.fn();
  const toggle = (isPressed: boolean) => (
    <Toggle isPressed={isPressed} onClick={onClick}>
      Remote
    </Toggle>
  );
  const screen = await render(toggle(false));
  const button = screen.getByRole("button", { name: "Remote" });
  await expect.element(button).toHaveAttribute("aria-pressed", "false");
  await button.click();
  await userEvent.keyboard(" {Enter}");
  expect(onClick).toHaveBeenCalledTimes(3);
  await screen.rerender(toggle(true));
  await expect.element(button).toHaveAttribute("aria-pressed", "true");
  expect((await axe.run(screen.container)).violations).toEqual([]);
});
