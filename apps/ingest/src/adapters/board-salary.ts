import type { NormalizedPosting } from "@jobdash/core";

type Salary = Pick<
  NormalizedPosting,
  "salaryMin" | "salaryMax" | "salaryCurrency" | "salaryPeriod" | "salaryText"
>;
export const NO_SALARY: Salary = {
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: null,
  salaryPeriod: null,
  salaryText: null,
};

type Stated = {
  min?: number | null | undefined;
  max?: number | null | undefined;
  currency?: string | null | undefined;
  /** Such as "1 YEAR", "per-hour-wage" or "month". */
  interval?: string | null | undefined;
};

/** A salary as a board states it. Amounts we can't place are kept as they were written. */
export function salaryFrom({ min, max, currency, interval }: Stated): Salary {
  const [salaryMin, salaryMax] = [min || null, max || null];
  if (salaryMin === null && salaryMax === null) return NO_SALARY;
  const period = /^(?:1 |per-)?(year|month|day|hour)\b/i.exec(interval ?? "")?.[1]?.toLowerCase();
  if (period && currency?.length === 3)
    return {
      salaryMin,
      salaryMax,
      salaryCurrency: currency,
      salaryPeriod: period as Salary["salaryPeriod"],
      salaryText: null,
    };
  const parts = [[salaryMin, salaryMax].filter(Boolean).join("–"), currency, interval];
  return { ...NO_SALARY, salaryText: parts.filter(Boolean).join(" ") };
}
