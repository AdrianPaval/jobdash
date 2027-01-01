import type { Change } from "@jobdash/core";
import { useTranslations } from "next-intl";

/** "↑ +3 pts". The arrow and the sign say it, never a colour: more demand is neither good nor bad. */
export function ChangeMark({ change }: { change: Change | undefined }) {
  const t = useTranslations("insights");
  if (change?.status !== "ok")
    return (
      <>
        <span aria-hidden className="text-mute">
          –
        </span>
        <span className="sr-only">{t("missingWeek")}</span>
      </>
    );
  const points = Math.round(change.value * 100);
  const [arrow, sign] = points > 0 ? ["↑", "+"] : points < 0 ? ["↓", "−"] : ["–", ""];
  return (
    <b className="font-semibold whitespace-nowrap text-ink">
      <span aria-hidden>{arrow} </span>
      {t("points", { sign, points: Math.abs(points) })}
    </b>
  );
}
