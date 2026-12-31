import { useLocale, useTranslations } from "next-intl";
import { formatClock } from "@/i18n/format-date";
import type { SaveStatus as Status } from "../autosave";

/** Whether the CV is saved. Read out only when it isn't: a message after every change would be noise. */
export function SaveStatus({ status }: { status: Status }) {
  const t = useTranslations();
  const locale = useLocale();
  const isWrong = status.is === "retrying" || status.is === "refused";
  const describe = () => {
    switch (status.is) {
      case "saved":
        return t("cvs.saved", { time: formatClock(status.at, locale) });
      case "refused":
        return t("cvs.refused", { reason: t(status.reason) });
      default:
        return t(`cvs.${status.is}`);
    }
  };
  const text = describe();
  return (
    <div className="text-meta">
      {!isWrong && <p className="text-mute">{text}</p>}
      <p role="status" className="font-semibold empty:hidden">
        {isWrong && text}
      </p>
    </div>
  );
}
