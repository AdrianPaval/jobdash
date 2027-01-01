import type { JobSalary } from "@jobdash/core";
import { NextIntlClientProvider } from "next-intl";
import { expect, test } from "vitest";
import { render } from "vitest-browser-react";
import en from "../../../../messages/en.json";
import it from "../../../../messages/it.json";
import { StatedSalary, useShortSalary } from "./salary";

const MESSAGES = { en, it };
const salary = (values: Partial<JobSalary>): JobSalary => ({
  ...{ stated: null, annualEuro: null, words: null, isFromText: false },
  ...values,
});
const IN_EURO = salary({
  stated: { min: 35_000, max: 45_000, currency: "EUR", period: "year" },
  annualEuro: { min: 35_000, max: 45_000 },
  isFromText: true,
});
const IN_DOLLARS = salary({
  stated: { min: 120_000, max: null, currency: "USD", period: "year" },
  annualEuro: { min: 113_368, max: null },
});
const DAILY = salary({ stated: { min: null, max: 300, currency: "EUR", period: "day" } });
const WORDS = salary({ words: "60000–80000" });

const Short = ({ of }: { of: JobSalary }) => useShortSalary(of) ?? "nothing";
/** Spaces in an amount don't break, so they are another character. */
const textOf = async (locale: "en" | "it", ui: React.ReactNode) => {
  const { container } = await render(
    <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone="Europe/Rome">
      {ui}
    </NextIntlClientProvider>,
  );
  return container.textContent?.replace(/\s/g, " ");
};

test.each([
  ["en", IN_EURO, "€35–45k"],
  ["it", IN_EURO, "35–45k €"],
  ["en", IN_DOLLARS, "≈ from €113k"],
  ["it", DAILY, "fino a 300 € al giorno"],
  ["en", WORDS, "nothing"],
] as const)("a list says it shortly, in %s", async (locale, of, text) => {
  expect(await textOf(locale, <Short of={of} />)).toBe(text);
});

test.each([
  ["en", IN_EURO, "Salary: €35,000–€45,000 a year · read in the description"],
  ["en", IN_DOLLARS, "Salary: from $120,000 a year · ≈ from €113k a year"],
  ["it", WORDS, "Retribuzione: 60000–80000 (valuta o periodo non indicati)"],
] as const)("the panel says it as it was stated, in %s", async (locale, of, text) => {
  expect(await textOf(locale, <StatedSalary salary={of} />)).toBe(text);
});
