import type { Trend as Data } from "@jobdash/core";
import { Clock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { formatDate, formatDay } from "@/i18n/format-date";
import { WeekChart } from "../charts/week-chart";
import { dateOf, noon } from "../dates";
import { TrendView } from "./trend-view";

type Props = {
  trend: Data;
  kind: "columns" | "line";
  title: string;
  heading: ReactNode;
  /** The head of the table's second column. */
  column: string;
  /** How a number reads on the axis, and in words. */
  format: (value: number) => string;
  inWords: (value: number) => string;
};

/** One number a week, as a chart and as a table, with what its marks mean. */
export function Trend({ trend, kind, title, heading, column, format, inWords }: Props) {
  const t = useTranslations("insights");
  const locale = useLocale();
  const gapOf = (number: Data["weeks"][number]["number"]) =>
    number.status === "insufficient"
      ? t("tooFew", { n: number.n })
      : t(number.status === "missing" ? "missingWeek" : "unrankedWeek");
  const { weeks, changedOn } = trend;
  const named = (sources: string[]) =>
    new Intl.ListFormat(locale, { type: "conjunction" }).format(sources);
  const outageOf = ({ degraded }: Data["weeks"][number]) =>
    degraded.length > 0 ? [t("outage", { sources: named(degraded) })] : [];

  const outages = weeks.filter(({ degraded }) => degraded.length > 0);
  const marks = [
    ...(weeks.some(({ number }) => number.status !== "ok") ? [t("gapsNote")] : []),
    ...(outages.length > 0
      ? [
          t("outageNote", {
            weeks: outages
              .map(({ week, degraded }) =>
                t("outageWeek", {
                  sources: named(degraded),
                  day: formatDay(noon(week), locale),
                }),
              )
              .join(", "),
          }),
        ]
      : []),
  ];
  const head = "sticky top-0 border-b border-line bg-sheet px-2.5 py-1.5 text-left text-label";
  return (
    <TrendView
      title={title}
      heading={heading}
      chart={<WeekChart {...{ trend, kind, format }} />}
      table={
        <div
          role="region"
          aria-label={title}
          tabIndex={0}
          className="max-h-[300px] overflow-y-auto rounded-chip border border-line bg-sheet"
        >
          <table className="w-full border-separate border-spacing-0">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                <th scope="col" className={`${head} font-semibold text-mute`}>
                  {t("week")}
                </th>
                <th scope="col" className={`${head} font-semibold text-mute`}>
                  {column}
                </th>
              </tr>
            </thead>
            <tbody>
              {weeks.toReversed().map((one) => (
                <tr key={one.week} className="group">
                  <th
                    scope="row"
                    className="border-b border-line-soft px-2.5 py-1 text-left font-normal whitespace-nowrap group-last:border-b-0"
                  >
                    {t("weekOf", { day: formatDate(noon(one.week), locale) })}
                  </th>
                  <td className="border-b border-line-soft px-2.5 py-1 group-last:border-b-0">
                    {one.number.status === "ok" ? (
                      <b className="font-semibold">{format(one.number.value)}</b>
                    ) : (
                      <span className="text-mute">{gapOf(one.number)}</span>
                    )}
                    {outageOf(one).map((outage) => (
                      <span key={outage} className="text-mute">
                        {" · "}
                        {outage}
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      }
      weeks={weeks.map((one) => ({
        week: t("weekOf", { day: formatDate(noon(one.week), locale) }),
        lines: [
          one.number.status === "ok" ? inWords(one.number.value) : gapOf(one.number),
          ...outageOf(one),
        ],
      }))}
      marks={marks}
      warnings={changedOn.map((day) => t("methodNote", { day: dateOf(day, locale) }))}
    />
  );
}

/** Stands in for a trend until there are 30 days of numbers. */
export function TrendsWait({ from }: { from: string }) {
  const t = useTranslations("insights");
  const locale = useLocale();
  return (
    <p className="flex gap-2.5 rounded-control border border-dashed border-mute px-3.5 py-3 text-meta text-mute">
      <Clock aria-hidden size={16} className="mt-0.5 flex-none" />
      <span>
        <b className="block text-row-title font-semibold text-ink">
          {t("waitTitle", { day: dateOf(from, locale) })}
        </b>
        {t("wait")}
      </span>
    </p>
  );
}
