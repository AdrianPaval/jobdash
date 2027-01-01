import type { JobSalary } from "@jobdash/core";
import { useFormatter, useTranslations } from "next-intl";

type Ends = { min: number | null; max: number | null };

/** "35–45", or only the end that is known, with its word. `put` adds the currency. */
function useEnds() {
  const t = useTranslations("jobs.salary");
  return ({ min, max }: Ends, put: (amount: string) => string, show: (n: number) => string) => {
    if (min !== null && max !== null)
      return show(min) === show(max) ? put(show(min)) : put(`${show(min)}–${show(max)}`);
    if (min !== null) return t("from", { amount: put(show(min)) });
    return max === null ? "" : t("upTo", { amount: put(show(max)) });
  };
}

/** Euros a year in thousands, such as "€35–45k". */
function useThousands() {
  const t = useTranslations("jobs.salary");
  const format = useFormatter();
  const ends = useEnds();
  return (euros: Ends) =>
    ends(
      euros,
      (amount) => t("thousands", { amount }),
      (n) => format.number(Math.round(n / 1_000)),
    );
}

/** As it was stated, such as "US$120,000–US$150,000 a year". */
function useStated() {
  const t = useTranslations("jobs.salary");
  const format = useFormatter();
  const ends = useEnds();
  return ({ min, max, currency, period }: NonNullable<JobSalary["stated"]>) =>
    t(`per.${period}`, {
      amount: ends(
        { min, max },
        (amount) => amount,
        (n) =>
          format.number(n, {
            style: "currency",
            currency,
            minimumFractionDigits: 0,
            maximumFractionDigits: Number.isInteger(n) ? 0 : 2,
          }),
      ),
    });
}

/**
 * What a list says: euros a year, with "≈" when we worked them out. A daily rate stays one. Null when there
 * is nothing to compare, as for an amount without a currency.
 */
export function useShortSalary(salary: JobSalary | null) {
  const t = useTranslations("jobs.salary");
  const thousands = useThousands();
  const asStated = useStated();
  if (!salary?.stated) return null;
  const { stated, annualEuro } = salary;
  if (!annualEuro) return asStated(stated);
  const amount = thousands(annualEuro);
  return stated.currency === "EUR" && stated.period === "year" ? amount : t("about", { amount });
}

/** The detail panel's line: the amount as it was stated, what that is in euros, and where we read it. */
export function StatedSalary({ salary }: { salary: JobSalary }) {
  const t = useTranslations("jobs.salary");
  const thousands = useThousands();
  const asStated = useStated();
  const { stated, annualEuro, words, isFromText } = salary;
  const isConverted = stated && !(stated.currency === "EUR" && stated.period === "year");
  return (
    <p className="text-meta break-words">
      <span className="text-mute">{t("title")}:</span>{" "}
      {stated ? (
        <b className="font-semibold">{asStated(stated)}</b>
      ) : (
        words && t("unplaced", { words })
      )}
      {annualEuro && isConverted && (
        <span className="text-mute"> · {t("inEuro", { amount: thousands(annualEuro) })}</span>
      )}
      {isFromText && <span className="text-mute"> · {t("fromText")}</span>}
    </p>
  );
}
