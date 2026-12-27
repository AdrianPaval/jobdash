import type { JobRow } from "@jobdash/core";
import { useLocale, useTranslations } from "next-intl";
import { formatDate } from "@/i18n/format-date";

/** Such as "Hybrid · Milano, IT", or nothing if the posting doesn't say. */
export function usePlace({ workMode, location }: JobRow) {
  const t = useTranslations("jobs.workMode");
  return [workMode === "unknown" ? null : t(workMode), location].filter(Boolean).join(" · ");
}

export function PostedOn({ date }: { date: Date }) {
  const locale = useLocale();
  return <time dateTime={date.toISOString()}>{formatDate(date, locale)}</time>;
}

export function NewTag() {
  const t = useTranslations("jobs");
  return (
    <span className="inline-block rounded-tag border border-ok-line px-1 align-[1px] text-tag font-bold text-ok">
      {t("new")}
    </span>
  );
}
