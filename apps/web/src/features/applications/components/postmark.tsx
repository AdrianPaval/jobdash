import { useLocale, useTranslations } from "next-intl";
import { formatDay } from "@/i18n/format-date";

const SIZES = { row: 38, card: 64, panel: 72 };
const WAVES_WIDTH = 72;

type Props = {
  savedAt: Date;
  /** The job's place in Apply next. */
  position: number;
  size: keyof typeof SIZES;
  /** Whether it was saved just now: then the postmark stamps in. */
  isNew?: boolean;
  /** Leaves its words out, where a button around it says them. */
  isDecoration?: boolean;
};

/** What a postmark says, such as "Saved 23 Dec, #3". */
export function usePostmarkLabel() {
  const t = useTranslations("applyNext");
  const locale = useLocale();
  return (savedAt: Date, position: number) =>
    t("postmark", { date: formatDay(savedAt, locale), position });
}

/** The sign of a saved job: its place in Apply next, and in the two larger sizes the day too. */
export function Postmark({ savedAt, position, size, isNew, isDecoration }: Props) {
  const t = useTranslations("applyNext");
  const locale = useLocale();
  const label = usePostmarkLabel()(savedAt, position);
  const height = SIZES[size];
  const isRow = size === "row";
  const width = isRow ? height : height + WAVES_WIDTH;
  const middle = height / 2;
  const digits = String(position).length;
  const text = { x: middle, textAnchor: "middle", fill: "currentColor" } as const;
  return (
    <span className={`inline-block flex-none align-middle ${isNew ? "stamp-in" : ""}`}>
      <svg
        {...(isDecoration ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block overflow-visible font-display font-bold text-stamp"
      >
        {/* It turns around the circle, which so stays in the middle of its row. */}
        <g transform={`rotate(-12 ${middle} ${middle})`}>
          <g fill="none" stroke="currentColor" strokeWidth={1.6}>
            <circle cx={middle} cy={middle} r={middle - 1.5} />
            {!isRow && (
              <>
                <circle cx={middle} cy={middle} r={middle - 5} strokeWidth={1} />
                {[-10, 0, 10].map((y) => (
                  <path key={y} d={`M${height + 4} ${middle + y} q8 -5 16 0 t16 0 t16 0 t16 0`} />
                ))}
              </>
            )}
          </g>
          {isRow ? (
            <text {...text} y={middle} dy="0.35em" fontSize={[18, 18, 15, 12][digits - 1] ?? 10}>
              {position}
            </text>
          ) : (
            <>
              <text {...text} y={middle - 10} fontSize={9}>
                {t("stamp").toLocaleUpperCase(locale)}
              </text>
              <text {...text} y={middle + 4} fontSize={14}>
                {formatDay(savedAt, locale).toLocaleUpperCase(locale)}
              </text>
              <text {...text} y={middle + 17} fontSize={11}>
                {t("number", { position: String(position) })}
              </text>
            </>
          )}
        </g>
      </svg>
    </span>
  );
}
