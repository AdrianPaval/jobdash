import axe from "axe-core";
import { expect, test } from "vitest";
import { render } from "vitest-browser-react";
import type { ErrorReason } from "./auth-client";
import { AuthForm } from "./auth-form";

type Texts = Partial<Record<ErrorReason, string>>;
const TEXTS: Texts = { wrongPassword: "Wrong password.", failed: "Something went wrong." };
const ITALIAN: Texts = { wrongPassword: "Password errata." };

const form = (onSubmit: () => Promise<ErrorReason | undefined>, texts = TEXTS) => (
  <AuthForm submitLabel="Send" errorText={(reason) => texts[reason] ?? reason} onSubmit={onSubmit}>
    <label>
      Name <input name="name" />
    </label>
  </AuthForm>
);

test("shows why it was refused, and has no accessibility errors", async () => {
  const screen = await render(form(() => Promise.resolve("wrongPassword")));
  await screen.getByRole("button", { name: "Send" }).click();
  await expect.element(screen.getByRole("alert")).toHaveTextContent("Wrong password.");
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

test("an error on the page follows a change of language", async () => {
  const refuse = () => Promise.resolve("wrongPassword" as const);
  const screen = await render(form(refuse));
  await screen.getByRole("button", { name: "Send" }).click();
  await expect.element(screen.getByRole("alert")).toHaveTextContent("Wrong password.");
  await screen.rerender(form(refuse, ITALIAN));
  await expect.element(screen.getByRole("alert")).toHaveTextContent("Password errata.");
});

test("can't be sent again until the first answer arrives", async () => {
  let answer: (reason?: "wrongPassword") => void = () => undefined;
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
