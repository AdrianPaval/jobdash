"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { daysSince, localDay } from "../calendar";

const never = () => () => undefined;

/** Such as "6 days ago", by the user's own calendar. Until the browser takes over it is by `serverDay`. */
export function DaysAgo({ day, serverDay }: { day: string; serverDay: string }) {
  const t = useTranslations("applications");
  const today = useSyncExternalStore(
    never,
    () => localDay(),
    () => serverDay,
  );
  return t("ago", { days: daysSince(day, today) });
}
