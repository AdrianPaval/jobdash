import { expect, test } from "vitest";
import { annualEuro, type Salary } from "./annual";

const salary = (values: Partial<Salary>): Salary => ({
  ...{ min: null, max: null, currency: "EUR", period: "year" },
  ...values,
});

test.each([
  ["a year", salary({ min: 35_000, max: 45_000 }), undefined, { min: 35_000, max: 45_000 }],
  [
    "a month, 12 times",
    salary({ min: 2_000, period: "month" }),
    undefined,
    { min: 24_000, max: null },
  ],
  ["a month, 14 times", salary({ min: 2_000, period: "month" }), 14, { min: 28_000, max: null }],
  [
    "an hour, 2,080 times",
    salary({ max: 20, period: "hour" }),
    undefined,
    { min: null, max: 41_600 },
  ],
  // 105,850 dollars, at 1.0585 for a euro.
  ["dollars", salary({ min: 105_850, currency: "USD" }), undefined, { min: 100_000, max: null }],
])("gives euros a year for %s", (_, stated, payments, euros) => {
  expect(annualEuro(stated, payments)).toEqual(euros);
});

test.each([
  ["a daily rate", salary({ min: 300, period: "day" })],
  ["a currency without a rate", salary({ min: 50_000, currency: "XXX" })],
  ["less than 8,000", salary({ min: 7_999 })],
  ["more than 400,000", salary({ max: 400_001 })],
])("gives none for %s", (_, stated) => {
  expect(annualEuro(stated)).toBeNull();
});
