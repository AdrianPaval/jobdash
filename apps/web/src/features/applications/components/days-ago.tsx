"use client";

import { Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import { daysSince, isQuiet } from "../calendar";
import { useToday } from "../use-today";

type Props = {
  day: string;
  serverDay: string;
  /** For one that waits for an answer: after so many days it says that none came. */
  quietAfter?: number | undefined;
};

/** Such as "6 days ago", or "No reply for 24 days", by the user's own calendar. */
export function DaysAgo({ day, serverDay, quietAfter }: Props) {
  const t = useTranslations("applications");
  const today = useToday(serverDay);
  const days = daysSince(day, today);
  if (quietAfter === undefined || !isQuiet(day, today, quietAfter)) return t("ago", { days });
  return (
    <span className="inline-flex items-center gap-1 font-bold text-ink">
      <Clock aria-hidden size={14} className="flex-none" />
      {t("noReply", { days })}
    </span>
  );
}
