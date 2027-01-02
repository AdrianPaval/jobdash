"use client";

import type { NextStep } from "@jobdash/core";
import { useLocale, useTranslations } from "next-intl";
import { formatCalendarDay } from "@/i18n/format-date";
import { daysUntil } from "../calendar";
import { useToday } from "../use-today";

type Props = { nextStep: NextStep; serverDay: string; size: "row" | "card" };

/** The day of a next step with its mark when it has passed, what it is, and how far off. */
export function NextStepDay({ nextStep: { on, label }, serverDay, size }: Props) {
  const t = useTranslations("applications");
  const locale = useLocale();
  const days = daysUntil(on, useToday(serverDay));
  const isCard = size === "card";
  return (
    <>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <time
          dateTime={on}
          className={`font-display font-bold ${isCard ? "text-title" : "text-[17px] leading-[1.2]"}`}
        >
          {formatCalendarDay(on, locale)}
        </time>
        {days < 0 && (
          <span className="rounded-tag border-[1.5px] border-ink px-1 text-tag font-bold">
            {t("overdue")}
          </span>
        )}
      </p>
      <p className={`[overflow-wrap:anywhere] ${isCard ? "" : "text-meta"}`}>
        {label}
        {label && " · "}
        <span className="text-mute">
          {days < 0 ? t("late", { days: -days }) : t("inDays", { days })}
        </span>
      </p>
    </>
  );
}
