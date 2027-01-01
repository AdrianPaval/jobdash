"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";

/** What is said about a week: its number first, then the week and anything else. */
export type WeekNote = { week: string; lines: string[] };

type Props = {
  title: string;
  /** What stands beside the switch. */
  heading: ReactNode;
  /** Drawn on the server, once for each width. */
  chart: ReactNode;
  table: ReactNode;
  weeks: WeekNote[];
  /** What the marks of the chart mean. The table says it in words. */
  marks: string[];
  /** What to know about the numbers, however they are shown. */
  warnings: string[];
};

/** A chart that can be read as a table too. */
export function TrendView({ title, heading, chart, table, weeks, marks, warnings }: Props) {
  const t = useTranslations("insights");
  const [view, setView] = useState<"chart" | "table">("chart");
  const notes = view === "chart" ? [...marks, ...warnings] : warnings;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-[1_1_260px]">{heading}</div>
        <ToggleGroup label={`${t("view")}: ${title}`} value={view} onValueChange={setView}>
          <ToggleGroupItem value="chart">{t("chart")}</ToggleGroupItem>
          <ToggleGroupItem value="table">{t("table")}</ToggleGroupItem>
        </ToggleGroup>
      </div>
      {view === "chart" ? (
        <Plot title={title} weeks={weeks}>
          {chart}
        </Plot>
      ) : (
        table
      )}
      {notes.length > 0 && (
        <div className="mt-2 grid max-w-[75ch] gap-1 text-label text-mute">
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      )}
    </>
  );
}

type Spot = { index: number; x: number };

/** One tab stop. The pointer and the arrows move over the weeks, and a screen reader hears each. */
function Plot({
  title,
  weeks,
  children,
}: Pick<Props, "title" | "weeks"> & { children: ReactNode }) {
  const t = useTranslations("insights");
  const keys = useId();
  const [spot, setSpot] = useState<Spot | null>(null);
  const [isSpoken, setIsSpoken] = useState(false);

  /** Where the weeks are, in the drawing that this width shows. In fractions of the box. */
  const areaOf = (box: HTMLElement) => {
    const shown = [...box.querySelectorAll("svg")].find((svg) => svg.getClientRects().length > 0);
    const left = Number(shown?.dataset.left);
    return { left, width: Number(shown?.dataset.right) - left };
  };
  const show = (box: HTMLElement, index: number) => {
    const { left, width } = areaOf(box);
    const kept = Math.min(Math.max(index, 0), weeks.length - 1);
    setSpot({ index: kept, x: left + ((kept + 0.5) / weeks.length) * width });
  };
  const point = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget;
    const { left, width } = areaOf(box);
    const { x, width: boxWidth } = box.getBoundingClientRect();
    setIsSpoken(false);
    show(box, Math.floor((((event.clientX - x) / boxWidth - left) / width) * weeks.length));
  };
  const press = (event: KeyboardEvent<HTMLElement>) => {
    const last = weeks.length - 1;
    const at = spot?.index ?? last + 1;
    const next = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: last }[event.key];
    if (event.key === "Escape") setSpot(null);
    if (next === undefined) return;
    event.preventDefault();
    setIsSpoken(true);
    show(event.currentTarget, next);
  };
  const note = spot && weeks[spot.index];
  return (
    <div
      role="group"
      aria-labelledby={keys}
      tabIndex={0}
      onKeyDown={press}
      onPointerMove={point}
      onPointerDown={point}
      onPointerLeave={() => {
        setSpot(null);
      }}
      onBlur={() => {
        setSpot(null);
      }}
      className="@container relative rounded-chip"
    >
      <span id={keys} className="sr-only">
        {t("chartKeys", { title })}
      </span>
      {children}
      {spot && note && (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <span
            className="absolute top-[6%] bottom-[14%] w-px bg-mute"
            style={{ left: percent(spot.x) }}
          />
          <span
            className="absolute top-0 z-10 w-max max-w-[220px] rounded-chip border border-line bg-sheet px-2.5 py-1.5 text-label"
            style={{
              left: percent(spot.x),
              // Beside the week, on the side that has more room.
              transform: spot.x < 0.5 ? "translateX(10px)" : "translateX(calc(-100% - 10px))",
            }}
          >
            <b className="block font-bold">{note.lines[0]}</b>
            <span className="block text-mute">{note.week}</span>
            {note.lines.slice(1).map((line) => (
              <span key={line} className="block text-mute">
                {line}
              </span>
            ))}
          </span>
        </div>
      )}
      <span role="status" className="sr-only">
        {isSpoken && note ? `${note.week}: ${note.lines.join(", ")}` : ""}
      </span>
    </div>
  );
}

const percent = (fraction: number) => `${fraction * 100}%`;
