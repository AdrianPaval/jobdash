import axe from "axe-core";
import { afterEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { CopyLine } from "./copy-line";

const TEXTS = { copy: "Copy", copied: "Copied.", copyFailed: "Select it and copy it yourself." };
const line = <CopyLine label="Link" value="https://app.example/#x" texts={TEXTS} />;

afterEach(() => vi.restoreAllMocks());

test("copies the value and says so", async () => {
  const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  const screen = await render(line);
  await screen.getByRole("button", { name: "Copy: Link" }).click();
  await expect.element(screen.getByRole("status")).toHaveTextContent("Copied.");
  expect(write.mock.calls).toEqual([["https://app.example/#x"]]);
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

test("says when the browser refused", async () => {
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("refused"));
  const screen = await render(line);
  await screen.getByRole("button", { name: "Copy: Link" }).click();
  await expect.element(screen.getByRole("status")).toHaveTextContent(TEXTS.copyFailed);
});
