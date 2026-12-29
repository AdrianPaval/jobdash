import axe from "axe-core";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { userEvent } from "vitest/browser";
import { Button } from "./button";
import { ConfirmDialog } from "./confirm-dialog";

function Example({ onConfirm }: { onConfirm: () => void }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <ConfirmDialog
      trigger={<Button>Delete</Button>}
      title="Delete this user?"
      text="It can't be undone."
      cancel="Cancel"
      confirm="Yes, delete"
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      onConfirm={onConfirm}
    />
  );
}

test("starts on Cancel, and Escape closes it and goes back to the button", async () => {
  const onConfirm = vi.fn();
  const screen = await render(<Example onConfirm={onConfirm} />);
  await userEvent.keyboard("{Tab}{Enter}");
  const dialog = screen.getByRole("alertdialog", { name: "Delete this user?" });
  await expect.element(dialog).toHaveAccessibleDescription("It can't be undone.");
  await expect.element(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  expect((await axe.run(dialog.element())).violations).toEqual([]);
  await userEvent.keyboard("{Escape}");
  await expect.element(dialog).not.toBeInTheDocument();
  await expect.element(screen.getByRole("button", { name: "Delete" })).toHaveFocus();
  expect(onConfirm).not.toHaveBeenCalled();
});

test("only the second button confirms", async () => {
  const onConfirm = vi.fn();
  const screen = await render(<Example onConfirm={onConfirm} />);
  await userEvent.keyboard("{Tab}{Enter}{Enter}");
  expect(onConfirm).not.toHaveBeenCalled();
  await userEvent.keyboard("{Enter}");
  await screen.getByRole("button", { name: "Yes, delete" }).click();
  expect(onConfirm).toHaveBeenCalledOnce();
});
