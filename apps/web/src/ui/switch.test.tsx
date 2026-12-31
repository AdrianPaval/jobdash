import axe from "axe-core";
import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { userEvent } from "vitest/browser";
import { Switch } from "./switch";

test("says whether it is on, and is switched by mouse and by keyboard", async () => {
  const onClick = vi.fn();
  const show = (isOn: boolean) => (
    <Switch isOn={isOn} on="On" off="Off" onClick={onClick}>
      Read every day
    </Switch>
  );
  const screen = await render(show(false));
  const control = screen.getByRole("switch", { name: "Read every day" });
  await expect.element(control).toHaveAttribute("aria-checked", "false");
  await control.click();
  await userEvent.keyboard(" {Enter}");
  expect(onClick).toHaveBeenCalledTimes(3);
  await screen.rerender(show(true));
  await expect.element(control).toHaveAttribute("aria-checked", "true");
  expect((await axe.run(screen.container)).violations).toEqual([]);
});
