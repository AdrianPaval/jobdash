import type { Cv } from "@jobdash/core";
import axe from "axe-core";
import { NextIntlClientProvider } from "next-intl";
import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import en from "../../../../messages/en.json";
import it from "../../../../messages/it.json";
import { DamagedCv } from "./damaged-cv";

const t = en.cvs.repair;
const stored = JSON.stringify({
  basics: { fullName: "Alex Rossi" },
  experience: [{ id: "job-01", role: "Developer", start: "spring 2021", oddKey: "Kept" }],
});

const show = (damaged: Partial<NonNullable<Cv["damaged"]>> = {}, locale: "en" | "it" = "en") =>
  render(
    <NextIntlClientProvider locale={locale} messages={{ cvs: { en, it }[locale].cvs }}>
      <DamagedCv
        name="Back end / EN"
        language="en"
        damaged={{ path: ["experience", 0, "start"], reason: "date", stored, ...damaged }}
        skills={[]}
        remove={<button type="button">Delete</button>}
      />
    </NextIntlClientProvider>,
  );

test("the field that doesn't fit says why, and a field we don't know shows too", async () => {
  const screen = await show();
  const start = page.getByRole("definition").filter({ hasText: "spring 2021" });
  await expect.element(start.getByText(t.reason.date)).toBeVisible();
  await expect.element(page.getByText(t.reason.date)).toBeVisible();
  await expect.element(page.getByText("oddKey")).toBeVisible();
  await expect.element(page.getByText("Kept")).toBeVisible();
  expect((await axe.run(screen.container)).violations).toEqual([]);
});

test("what has no field of its own is said above, in Italian too", async () => {
  await show({ path: ["projects"], reason: "missing" }, "it");
  const words = it.cvs.repair;
  await expect
    .element(
      page.getByText(
        words.where
          .replace("{place}", words.field.projects)
          .replace("{reason}", words.reason.missing),
      ),
    )
    .toBeVisible();
});

test("all the text can be copied, and the data downloaded as it is stored", async () => {
  const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  const files: { name: string; blob: Blob }[] = [];
  const create = vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    files.push({ name: "", blob: blob as Blob });
    return "blob:test";
  });
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const last = files.at(-1);
    if (last) last.name = this.download;
  });
  await show();
  await page.getByRole("button", { name: t.copy }).click();
  expect(write.mock.calls[0]?.[0]).toContain("Role: Developer");
  await page.getByRole("button", { name: t.download }).click();
  expect(files[0]?.name).toBe("Back-end-EN-saved-data.json");
  expect(await files[0]?.blob.text()).toBe(stored);
  for (const spy of [write, create, click]) spy.mockRestore();
});
