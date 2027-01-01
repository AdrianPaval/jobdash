import { scaleLinear, type ScaleLinear } from "d3-scale";
import { SIZES } from "./sizes";

export type Range = { p25: number; p50: number; p75: number };
type Props = {
  range: Range;
  /** The most that the axis must hold: the same in every row, so that they can be compared. */
  most: number;
  format: (value: number) => string;
};

const HEIGHT = 50;
const AXIS_HEIGHT = 20;
const BAND = { top: 20, height: 10 };
/** Room for half a label at the start, and for a whole one after the highest end. */
const [LEFT, RIGHT] = [20, 48];

const round = (value: number) => Math.round(value * 10) / 10;
const scaleOf = (most: number, width: number) =>
  scaleLinear()
    .domain([0, most])
    .nice(4)
    .range([LEFT, width - RIGHT]);

function Grid({ x, height }: { x: ScaleLinear<number, number>; height: number }) {
  return x
    .ticks(4)
    .map((tick) => (
      <path key={tick} d={`M${round(x(tick))},0V${height}`} className="stroke-line-soft" />
    ));
}

/** The middle half of the salaries as a band, its ends below it and the median above. */
export function RangeChart({ range: { p25, p50, p75 }, most, format }: Props) {
  return SIZES.map(({ width, look }) => {
    const x = scaleOf(most, width);
    const [start, middle, end] = [round(x(p25)), round(x(p50)), round(x(p75))];
    const below = BAND.top + BAND.height + 14;
    return (
      <svg
        key={width}
        aria-hidden
        viewBox={`0 0 ${width} ${HEIGHT}`}
        className={`h-auto w-full ${look}`}
      >
        <Grid x={x} height={HEIGHT} />
        <rect
          data-mark="range"
          x={start}
          y={BAND.top}
          width={Math.max(round(end - start), 2)}
          height={BAND.height}
          rx={4}
          className="fill-chart-1"
        />
        <path
          data-mark="median"
          d={`M${middle},${BAND.top - 4}V${BAND.top + BAND.height + 4}`}
          strokeWidth={2.5}
          className="stroke-ink"
        />
        <text
          x={middle}
          y={BAND.top - 7}
          textAnchor="middle"
          className="fill-ink text-label font-bold"
        >
          {format(p50)}
        </text>
        {/* Away from each other, so that a narrow band keeps them apart. */}
        <text x={start} y={below} textAnchor="end" className="fill-mute text-tag">
          {format(p25)}
        </text>
        <text x={end} y={below} className="fill-mute text-tag">
          {format(p75)}
        </text>
      </svg>
    );
  });
}

/** The euros below the last row. */
export function RangeAxis({ most, format }: Pick<Props, "most" | "format">) {
  return SIZES.map(({ width, look }) => {
    const x = scaleOf(most, width);
    return (
      <svg
        key={width}
        aria-hidden
        viewBox={`0 0 ${width} ${AXIS_HEIGHT}`}
        className={`h-auto w-full ${look}`}
      >
        <path d={`M${LEFT},0.5H${width - RIGHT}`} className="stroke-line" />
        {x.ticks(4).map((tick) => (
          <text
            key={tick}
            x={round(x(tick))}
            y={15}
            textAnchor="middle"
            className="fill-mute text-tag"
          >
            {format(tick)}
          </text>
        ))}
      </svg>
    );
  });
}
