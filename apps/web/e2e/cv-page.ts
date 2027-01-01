import { expect, type Page } from "@playwright/test";
import type { Messages } from "./messages";

export const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

/** The page's parts, by what they say. */
export const partsOf = (page: Page, { cvs, shell }: Messages) => ({
  newCv: page.getByRole("button", { name: cvs.new }),
  dialog: page.getByRole("dialog", { name: cvs.new }),
  picker: page.getByRole("combobox", { name: cvs.picker.label }),
  years: (skill: string) => page.getByRole("textbox", { name: fill(cvs.years, { skill }) }),
  remove: (skill: string) => page.getByRole("button", { name: fill(cvs.remove, { skill }) }),
  field: (name: keyof typeof cvs.text) =>
    page.getByRole("textbox", { name: cvs.text[name], exact: true }),
  details: page.getByRole("button", { name: cvs.details }),
  saved: page.getByText(new RegExp(`^${fill(cvs.saved, { time: "\\d\\d:\\d\\d" })}$`)),
  /** The rail, the page's header and the phone's bar have one each. Only one shows. */
  active: page.getByRole("combobox", { name: shell.activeCv }).filter({ visible: true }),
  toast: (text: string) => page.getByRole("status").getByText(text, { exact: true }),
});

/** Makes a CV the short way. */
export async function makeCv(page: Page, messages: Messages, name: string) {
  const { newCv, dialog, picker } = partsOf(page, messages);
  await page.goto("/cvs");
  await newCv.click();
  await dialog.getByRole("textbox", { name: messages.cvs.name }).fill(name);
  await dialog.getByRole("button", { name: messages.cvs.create }).click();
  await expect(picker).toBeFocused();
}
