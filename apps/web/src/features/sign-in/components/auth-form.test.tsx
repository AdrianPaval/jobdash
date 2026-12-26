import axe from "axe-core";
import { expect, test } from "vitest";
import { render } from "vitest-browser-react";
import { AuthForm } from "./auth-form";

const form = (onSubmit: () => Promise<string | undefined>) => (
  <AuthForm submitLabel="Send" failedMessage="Something went wrong." onSubmit={onSubmit}>
    <label>
      Name <input name="name" />
    </label>
  </AuthForm>
);

test("shows why it was refused, and has no accessibility errors", async () => {
  const screen = await render(form(() => Promise.resolve("Wrong password.")));
  await screen.getByRole("button", { name: "Send" }).click();
  await expect.element(screen.getByRole("alert")).toHaveTextContent("Wrong password.");
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

test("can't be sent again until the first answer arrives", async () => {
  let answer: (message?: string) => void = () => undefined;
  const screen = await render(
    form(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    ),
  );
  const button = screen.getByRole("button", { name: "Send" });
  await button.click();
  await expect.element(button).toBeDisabled();
  answer();
  await expect.element(button).toBeEnabled();
});

test("a crash shows the general message", async () => {
  const screen = await render(form(() => Promise.reject(new Error("offline"))));
  await screen.getByRole("button", { name: "Send" }).click();
  await expect.element(screen.getByRole("alert")).toHaveTextContent("Something went wrong.");
});

test("the browser reaches nothing outside this computer", async () => {
  await expect(fetch("https://example.com/", { mode: "no-cors" })).rejects.toThrow();
});
