import type { SALARY_PERIODS } from "@jobdash/db/schema/jobs";

/** An amount as it was stated. One end is null when only the other was given. */
export type Salary = {
  min: number | null;
  max: number | null;
  /** ISO code. */
  currency: string;
  period: (typeof SALARY_PERIODS)[number];
};
export type Range = { min: number | null; max: number | null };

/** Raise it with every change of the rates, hours or limits below: the next run then works the euros out again. */
export const SALARY_CONFIG_VERSION = 1;

/** Units for one euro: the European Central Bank's reference rates of 2026-12-31, updated by hand. */
const PER_EURO: Record<string, number> = {
  EUR: 1,
  AUD: 1.633,
  BRL: 6.0522,
  CAD: 1.5278,
  CHF: 0.9209,
  CNY: 7.0565,
  CZK: 24.504,
  DKK: 7.4757,
  GBP: 0.833,
  HKD: 8.302,
  HUF: 364.45,
  IDR: 19605.54,
  ILS: 3.5756,
  INR: 99.0043,
  ISK: 135,
  JPY: 172.11,
  KRW: 1406.06,
  MXN: 21.2019,
  MYR: 4.4245,
  NOK: 10.593,
  NZD: 1.9824,
  PHP: 68.035,
  PLN: 4.4463,
  RON: 5.349,
  SEK: 11.2275,
  SGD: 1.3794,
  THB: 36.084,
  TRY: 54.8701,
  USD: 1.0585,
  ZAR: 19.1336,
};
/** A daily rate has none: it is mostly a freelancer's, which isn't a salary. */
const TIMES_A_YEAR = { year: 1, month: 12, hour: 52 * 40, day: null } as const;
/** What a year's pay can be. Anything else is a mistake, or isn't pay (ADR 0025). */
const LIMITS = { min: 8_000, max: 400_000 };

/** In euros, or null for a currency we have no rate of. */
export const inEuro = (amount: number, currency: string) => {
  const rate = PER_EURO[currency.toUpperCase()];
  return rate === undefined ? null : amount / rate;
};

/**
 * What it comes to in euros a year, before tax. Null when we can't say. `payments` is how many months' pay
 * a year has, when the posting says it.
 */
export function annualEuro(
  { min, max, currency, period }: Salary,
  payments: number = TIMES_A_YEAR.month,
): Range | null {
  const times = period === "month" ? payments : TIMES_A_YEAR[period];
  const middle = ((min ?? max ?? 0) + (max ?? min ?? 0)) / 2;
  const euros = inEuro(middle, currency);
  if (times === null || euros === null) return null;
  const annual = euros * times;
  if (annual < LIMITS.min || annual > LIMITS.max) return null;
  const yearly = (amount: number | null) =>
    amount === null ? null : Math.round((amount / middle) * annual);
  return { min: yearly(min), max: yearly(max) };
}
