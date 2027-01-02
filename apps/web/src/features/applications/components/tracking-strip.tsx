import type { Move, SentStatus } from "@jobdash/core";
import { useLocale, useTranslations } from "next-intl";
import { formatCalendarDay } from "@/i18n/format-date";

/** Filled where the application stands, and square where it ended. */
function Mark({ status, isCurrent }: { status: SentStatus; isCurrent: boolean }) {
  const isOver = status === "rejected" || status === "withdrawn";
  return (
    <span
      aria-hidden
      className={`relative block size-[11px] flex-none border-[1.6px] border-stamp ${isCurrent ? "bg-stamp" : "bg-sheet"} ${isCurrent && isOver ? "rounded-hair" : "rounded-pill"}`}
    />
  );
}

/** What happened to an application, in the order it happened. */
export function TrackingStrip({ history }: { history: Move[] }) {
  const t = useTranslations("applications");
  const locale = useLocale();
  return (
    <ol aria-label={t("history")} className="flex flex-wrap gap-y-2.5">
      {history.map(({ status, on }, index) => {
        const isCurrent = index === history.length - 1;
        return (
          <li
            key={index}
            aria-current={isCurrent ? "step" : undefined}
            className="relative min-w-[76px] flex-[0_1_140px] pr-2 not-last:before:absolute not-last:before:top-[4.5px] not-last:before:right-0 not-last:before:left-[11px] not-last:before:h-[1.6px] not-last:before:bg-stamp"
          >
            <Mark status={status} isCurrent={isCurrent} />
            <span
              className={`mt-[5px] block text-meta leading-[1.35] ${isCurrent ? "font-bold" : "text-mute"}`}
            >
              {t(`status.${status}`)}
            </span>
            <time
              dateTime={on}
              className={`block text-label leading-[1.35] ${isCurrent ? "" : "text-mute"}`}
            >
              {formatCalendarDay(on, locale)}
            </time>
          </li>
        );
      })}
    </ol>
  );
}

/** The strip's short form: only where the application stands, and since when. */
export function LastStop({ status, on }: Move) {
  const t = useTranslations("applications");
  const locale = useLocale();
  return (
    <span className="inline-grid grid-cols-[11px_auto] items-center gap-x-[7px] text-left text-meta leading-[1.35]">
      <Mark status={status} isCurrent />
      <b className="font-bold">{t(`status.${status}`)}</b>{" "}
      <time dateTime={on} className="col-start-2 text-label whitespace-nowrap text-mute">
        {formatCalendarDay(on, locale)}
      </time>
    </span>
  );
}
