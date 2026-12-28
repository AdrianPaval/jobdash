import axe from "axe-core";
import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { userEvent } from "vitest/browser";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { Field, SelectField } from "./field";

const form = (onSubmit: () => void) => (
  <form
    onSubmit={(event) => {
      event.preventDefault();
      onSubmit();
    }}
  >
    <Field label="Email" name="email" type="email" />
    <Checkbox label="I've saved the codes" name="saved" required />
    <Button type="submit">Finish</Button>
    <Button>Something else</Button>
  </form>
);

test("a form works by keyboard alone, and a required box must be ticked first", async () => {
  const onSubmit = vi.fn();
  const screen = await render(form(onSubmit));
  await userEvent.keyboard("{Tab}a@example.com{Tab}{Tab}{Enter}");
  await expect.element(screen.getByLabelText("Email")).toHaveValue("a@example.com");
  expect(onSubmit).not.toHaveBeenCalled();
  // The browser moved the focus to the box.
  await expect.element(screen.getByRole("checkbox")).toHaveFocus();
  await userEvent.keyboard(" {Tab}{Enter}");
  await expect.element(screen.getByRole("checkbox")).toBeChecked();
  expect(onSubmit).toHaveBeenCalledOnce();
});

test("a button sends the form only when it says so", async () => {
  const onSubmit = vi.fn();
  const screen = await render(form(onSubmit));
  await screen.getByText("I've saved the codes").click();
  await expect.element(screen.getByRole("checkbox")).toBeChecked();
  await screen.getByRole("button", { name: "Something else" }).click();
  expect(onSubmit).not.toHaveBeenCalled();
});

test("has no accessibility errors", async () => {
  const screen = await render(form(vi.fn()));
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

test("a field's help and a choice's label reach a screen reader", async () => {
  const screen = await render(
    <>
      <Field label="Email" name="email" help="Only this address may use it." />
      <SelectField label="Role" name="role" defaultValue="member">
        <option value="user">Guest</option>
        <option value="member">Member</option>
      </SelectField>
    </>,
  );
  await expect
    .element(screen.getByLabelText("Email"))
    .toHaveAccessibleDescription("Only this address may use it.");
  await expect.element(screen.getByRole("combobox", { name: "Role" })).toHaveValue("member");
  expect((await axe.run(screen.container)).violations).toEqual([]);
});
