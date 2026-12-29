import axe from "axe-core";
import { expect, test } from "vitest";
import { render } from "vitest-browser-react";
import { ToastProvider, useToast } from "./toast";

function Trigger({ text }: { text: string }) {
  const showToast = useToast();
  return (
    <button
      type="button"
      onClick={() => {
        showToast(text);
      }}
    >
      {text}
    </button>
  );
}

test("the last message is read out, until it is dismissed", async () => {
  const screen = await render(
    <ToastProvider dismiss="Dismiss">
      <Trigger text="One" />
      <Trigger text="Two" />
    </ToastProvider>,
  );
  const status = screen.getByRole("status");
  const message = (text: string) => status.getByText(text, { exact: true });
  await expect.element(status).toBeInTheDocument();
  await screen.getByRole("button", { name: "One" }).click();
  await expect.element(message("One")).toBeVisible();
  await screen.getByRole("button", { name: "Two" }).click();
  await expect.element(message("Two")).toBeVisible();
  await expect.element(message("One")).not.toBeInTheDocument();
  expect((await axe.run(screen.container)).violations).toEqual([]);
  await screen.getByRole("button", { name: "Dismiss" }).click();
  await expect.element(status).toBeEmptyDOMElement();
});
