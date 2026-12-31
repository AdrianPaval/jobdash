import axe from "axe-core";
import { afterEach, expect, test, vi } from "vitest";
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
  const before = message("Two").element();
  await screen.getByRole("button", { name: "Two" }).click();
  await expect
    .poll(() => before.isConnected, { message: "the same words are read out again" })
    .toBe(false);
  await screen.getByRole("button", { name: "Dismiss" }).click();
  await expect.element(status).toBeEmptyDOMElement();
});

afterEach(() => {
  vi.useRealTimers();
});

test("an action closes the message, which waits while someone is about to press it", async () => {
  const undo = vi.fn();
  function Remove() {
    const showToast = useToast();
    return (
      <button type="button" onClick={() => showToast("Removed.", { label: "Undo", run: undo })}>
        Remove
      </button>
    );
  }
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const screen = await render(
    <ToastProvider dismiss="Dismiss">
      <Remove />
    </ToastProvider>,
  );
  const status = screen.getByRole("status");
  const press = (name: string) => {
    const button = screen.getByRole("button", { name }).element() as HTMLElement;
    button.focus();
    button.click();
  };
  press("Remove");
  await expect.element(status.getByText("Removed.")).toBeVisible();
  (screen.getByRole("button", { name: "Undo" }).element() as HTMLElement).focus();
  // A mouse that only passes over it changes nothing.
  const box = status.getByText("Removed.").element().parentElement;
  box?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
  box?.dispatchEvent(
    new PointerEvent("pointerout", { bubbles: true, relatedTarget: document.body }),
  );
  await vi.advanceTimersByTimeAsync(20_000);
  await expect.element(status.getByText("Removed.")).toBeVisible();
  press("Undo");
  expect(undo).toHaveBeenCalledOnce();
  await expect.element(status).toBeEmptyDOMElement();

  press("Remove");
  await expect.element(status.getByText("Removed.")).toBeVisible();
  await vi.advanceTimersByTimeAsync(9_000);
  await expect.element(status).toBeEmptyDOMElement();
});
