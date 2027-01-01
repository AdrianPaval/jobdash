import type { MarketInsights, MarketSalary } from "@jobdash/core";
import { Info } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { SECTION_HEADING } from "@/ui/section-heading";
import { RangeAxis, RangeChart } from "../charts/range-chart";
import { dateOf } from "../dates";
import { ChartSwitch } from "./chart-switch";
import { ThinMark } from "./thin-mark";

type Props = { data: Pick<MarketInsights, "salaries" | "since" | "asOf"> };

/** What the role's jobs pay, in Italy and next to it remote. The toggles don't change it. */
export function Salaries({ data: { salaries, since, asOf } }: Props) {
  const t = useTranslations("insights");
  const locale = useLocale();
  const title = t("salary.title");
  const most = Math.max(...salaries.map(({ range }) => (range.status === "ok" ? range.p75 : 0)));
  const heading = (
    <>
      <h2 id="salary" className={SECTION_HEADING}>
        {title}
      </h2>
      <p className="mt-1 max-w-[75ch] text-meta text-mute">{t("salary.definition")}</p>
      <p className="mt-1 text-label text-mute">
        {since ? t("windowSince", { day: dateOf(since, locale) }) : t("window")} ·{" "}
        {t("asOf", { day: dateOf(asOf, locale) })}
      </p>
    </>
  );
  const chart = <Rows salaries={salaries} most={most} />;
  return (
    <section
      aria-labelledby="salary"
      className="mt-3.5 rounded-sheet border border-line bg-sheet px-3 pt-4 pb-3.5 md:px-[18px]"
    >
      {most > 0 ? (
        <ChartSwitch
          title={title}
          heading={heading}
          chart={chart}
          table={<Table title={title} salaries={salaries} />}
        />
      ) : (
        // No number to draw, so there is nothing to switch.
        <>
          <div className="mb-3">{heading}</div>
          {chart}
        </>
      )}
      <p className="mt-3 max-w-[75ch] text-label text-mute">{t("salary.bothShown")}</p>
      <p className="mt-1.5 flex max-w-[75ch] gap-2 text-meta text-mute">
        <Info aria-hidden size={16} className="mt-px flex-none" />
        {t("salary.curated")}
      </p>
    </section>
  );
}

function useEuros() {
  const t = useTranslations("jobs.salary");
  const format = useFormatter();
  return (euros: number) => t("thousands", { amount: format.number(Math.round(euros / 1_000)) });
}

function Rows({ salaries, most }: { salaries: MarketSalary[]; most: number }) {
  const t = useTranslations("insights.salary");
  const euros = useEuros();
  return (
    <div className="@container">
      <ul className="grid gap-3">
        {salaries.map(({ market, range, disclosed }) => (
          <li key={market}>
            <p className="flex flex-wrap gap-x-2 text-meta">
              <b className="font-semibold">{t(`markets.${market}`)}</b>
              <span className="text-mute">
                {t("quotedCount", { n: range.n })}
                {disclosed.status === "ok" &&
                  ` · ${t("disclosed", { share: disclosed.value, n: disclosed.n })}`}
              </span>
            </p>
            {range.status === "ok" ? (
              <>
                <p className="sr-only">
                  {t("inWords", {
                    p25: euros(range.p25),
                    p50: euros(range.p50),
                    p75: euros(range.p75),
                  })}
                </p>
                <RangeChart range={range} most={most} format={euros} />
              </>
            ) : (
              <p className="mt-1.5">
                <ThinMark n={range.n} size="figure" />
              </p>
            )}
          </li>
        ))}
      </ul>
      {most > 0 && <RangeAxis most={most} format={euros} />}
    </div>
  );
}

/** The markets side by side, so that it fits the narrowest phone. */
function Table({ title, salaries }: { title: string; salaries: MarketSalary[] }) {
  const t = useTranslations("insights.salary");
  const all = useTranslations("insights");
  const euros = useEuros();
  const head =
    "border-b border-line px-2.5 py-1.5 text-left align-bottom text-label font-semibold text-mute";
  const cell = "border-b border-line-soft px-2.5 py-1.5 align-top group-last:border-b-0";
  const rowHead = `${cell} text-left font-normal`;
  return (
    <div className="max-w-[640px] rounded-chip border border-line">
      <table className="w-full table-fixed">
        <caption className="sr-only">{title}</caption>
        <thead>
          <tr>
            <th scope="col" className={head}>
              {t("market")}
            </th>
            {salaries.map(({ market }) => (
              <th key={market} scope="col" className={head}>
                {t(`markets.${market}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(["p25", "p50", "p75"] as const).map((point, index) => (
            <tr key={point} className="group">
              <th scope="row" className={rowHead}>
                {t(point)}
              </th>
              {salaries.map(({ market, range }) =>
                range.status === "ok" ? (
                  <td key={market} className={`${cell} ${point === "p50" ? "font-semibold" : ""}`}>
                    {euros(range[point])}
                  </td>
                ) : (
                  index === 0 && (
                    <td key={market} rowSpan={3} className={`${cell} text-mute`}>
                      {all("tooFew", { n: range.n })}
                    </td>
                  )
                ),
              )}
            </tr>
          ))}
          <tr className="group">
            <th scope="row" className={rowHead}>
              {t("quoted")}
            </th>
            {salaries.map(({ market, range }) => (
              <td key={market} className={cell}>
                {all("number", { value: range.n })}
              </td>
            ))}
          </tr>
          <tr className="group">
            <th scope="row" className={rowHead}>
              {t("disclosedHead")}
            </th>
            {salaries.map(({ market, disclosed }) => (
              <td key={market} className={cell}>
                {disclosed.status === "ok" ? (
                  all("percent", { share: disclosed.value })
                ) : (
                  <span className="text-mute">{all("tooFew", { n: disclosed.n })}</span>
                )}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
