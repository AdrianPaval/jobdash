import type { Trend } from "@jobdash/core";
import { scaleLinear } from "d3-scale";
import { area, line } from "d3-shape";
import { useLocale, useTranslations } from "next-intl";
import { formatDay } from "@/i18n/format-date";
import { noon } from "../dates";

/*
 * Drawn on the server, so that d3 never reaches the browser. The server can't measure, and one drawing
 * stretched to every width would stretch its text too: so there is one for each width, and the box shows the
 * one that fits.
 */
const SIZES = [
  { width: 340, look: "@min-[460px]:hidden" },
  { width: 460, look: "hidden @min-[460px]:block @min-[620px]:hidden" },
  { width: 620, look: "hidden @min-[620px]:block @min-[780px]:hidden" },
  { width: 780, look: "hidden @min-[780px]:block @min-[940px]:hidden" },
  { width: 940, look: "hidden @min-[940px]:block" },
];
const HEIGHT = 190;
const TOP = 12;
const BOTTOM = 26;
const LEFT = 44;
const BASE = HEIGHT - BOTTOM;
const MAX_COLUMN = 24;
const CORNER = 4;
const MONTH_WIDTH = 34;

type Props = {
  trend: Trend;
  kind: "columns" | "line";
  /** How a number reads on the axis. */
  format: (value: number) => string;
};

/** One number a week. A week without one is a gap with a dotted baseline, never a guess. */
export function WeekChart(props: Props) {
  return SIZES.map((size) => <Drawing key={size.width} {...props} {...size} />);
}

const round = (value: number) => Math.round(value * 10) / 10;

function Drawing({ trend, kind, format, width, look }: Props & (typeof SIZES)[number]) {
  const t = useTranslations("insights");
  const locale = useLocale();
  const { weeks, changedOn } = trend;
  const values = weeks.map(({ number }) => (number.status === "ok" ? number.value : null));
  const isLine = kind === "line";
  const right = width - (isLine ? 48 : 8);
  const step = (right - LEFT) / weeks.length;
  const y = scaleLinear()
    .domain([0, Math.max(isLine ? 0.01 : 1, ...values.map((value) => value ?? 0))])
    .nice(4)
    .range([BASE, TOP]);
  const middle = (index: number) => LEFT + (index + 0.5) * step;
  const bar = Math.min(MAX_COLUMN, step * (weeks.length > 30 ? 0.82 : 0.7));
  const ticks = y.ticks(4).filter((tick) => isLine || Number.isInteger(tick));

  const bands = weeks.flatMap(({ degraded }, index) =>
    degraded.length > 0
      ? [`M${round(LEFT + index * step)},${TOP}h${round(step)}V${BASE}h${-round(step)}Z`]
      : [],
  );
  const gaps = values.flatMap((value, index) =>
    value === null ? [`M${round(middle(index) - bar / 2)},${BASE - 2}h${round(bar)}`] : [],
  );
  const last = values.findLastIndex((value) => value !== null);
  const lastValue = values[last];
  // Two lines of text would overlap, so a month without room has no name.
  const months = weeks
    .map(({ week }, index) => ({ week, x: middle(index) }))
    .filter(({ week }, index, all) => week.slice(0, 7) !== all[index - 1]?.week.slice(0, 7));
  const every = Math.ceil((months.length * MONTH_WIDTH) / (right - LEFT));
  const monthOf = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${width} ${HEIGHT}`}
      data-left={LEFT / width}
      data-right={right / width}
      className={`h-auto w-full ${look}`}
    >
      {ticks.map((tick) => (
        <g key={tick}>
          <path d={`M${LEFT},${round(y(tick))}H${right}`} className="stroke-line-soft" />
          <text x={LEFT - 6} y={round(y(tick)) + 4} textAnchor="end" className="fill-mute text-tag">
            {format(tick)}
          </text>
        </g>
      ))}
      {bands.length > 0 && (
        <path data-mark="outage" d={bands.join("")} className="fill-outage-wash" />
      )}
      <path d={`M${LEFT},${BASE}H${right}`} className="stroke-line" />
      {isLine ? (
        <Line values={values} x={middle} y={y} />
      ) : (
        <path
          data-mark="columns"
          d={values
            .flatMap((value, index) =>
              value ? [column(middle(index) - bar / 2, bar, y(value))] : [],
            )
            .join("")}
          className="fill-chart-1"
        />
      )}
      {gaps.length > 0 && (
        <path
          data-mark="gap"
          d={gaps.join("")}
          strokeWidth={2}
          strokeDasharray="2 2"
          className="fill-none stroke-mute"
        />
      )}
      {changedOn.map((day) => {
        const index = weeks.findLastIndex(({ week }) => week <= day);
        const x = round(LEFT + index * step);
        const isLate = x > width * 0.6;
        return (
          <g key={day} data-mark="method">
            <path
              d={`M${x},${TOP}V${BASE}`}
              strokeWidth={1.5}
              strokeDasharray="4 3"
              className="stroke-mute"
            />
            <text
              x={isLate ? x - 4 : x + 4}
              y={TOP + 8}
              textAnchor={isLate ? "end" : "start"}
              className="fill-mute stroke-sheet text-tag [paint-order:stroke] [stroke-width:3px]"
            >
              {t("methodChanged", { day: formatDay(noon(day), locale) })}
            </text>
          </g>
        );
      })}
      {isLine && lastValue != null && (
        <text
          x={round(middle(last)) + 9}
          y={round(y(lastValue)) + 4}
          className="fill-ink text-label font-bold"
        >
          {format(lastValue)}
        </text>
      )}
      {months
        .filter((_, index) => index % every === 0)
        .map(({ week, x }) => (
          <text
            key={week}
            x={round(x)}
            y={HEIGHT - 8}
            textAnchor="middle"
            className="fill-mute text-tag"
          >
            {monthOf.format(noon(week))}
          </text>
        ))}
    </svg>
  );
}

/** A square foot on the baseline and a round head. */
function column(x: number, width: number, top: number) {
  const corner = Math.min(CORNER, BASE - top, width / 2);
  return `M${round(x)},${BASE}V${round(top + corner)}q0,${-round(corner)} ${round(corner)},${-round(corner)}h${round(width - 2 * corner)}q${round(corner)},0 ${round(corner)},${round(corner)}V${BASE}Z`;
}

type LineProps = {
  values: (number | null)[];
  x: (index: number) => number;
  y: (value: number) => number;
};

function Line({ values, x, y }: LineProps) {
  const isThere = (value: number | null) => value !== null;
  const at = (_: number | null, index: number) => round(x(index));
  const height = (value: number | null) => round(y(value ?? 0));
  const last = values.findLastIndex(isThere);
  return (
    <>
      <path
        d={area<number | null>().defined(isThere).x(at).y0(BASE).y1(height)(values) ?? ""}
        className="fill-chart-1 opacity-10"
      />
      <path
        data-mark="line"
        d={line<number | null>().defined(isThere).x(at).y(height)(values) ?? ""}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        className="fill-none stroke-chart-1"
      />
      {values.map((value, index) => {
        // A week between two gaps would have no line at all.
        const isAlone = values[index - 1] == null && values[index + 1] == null;
        return value !== null && (isAlone || index === last) ? (
          <circle
            key={index}
            cx={round(x(index))}
            cy={height(value)}
            r={5}
            strokeWidth={2}
            className="fill-chart-1 stroke-sheet"
          />
        ) : null;
      })}
    </>
  );
}
