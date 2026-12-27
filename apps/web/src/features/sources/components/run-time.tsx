import { useLocale } from "next-intl";
import { formatTime } from "@/i18n/format-date";

/** When a run started, such as "23 Dec 2026, 04:17". */
export function RunTime({ date }: { date: Date }) {
  return <time dateTime={date.toISOString()}>{formatTime(date, useLocale())}</time>;
}
