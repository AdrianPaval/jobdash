import type { AiOverview } from "@jobdash/core";
import { useLocale, useTranslations } from "next-intl";
import { formatDollars } from "@/i18n/format-dollars";
import { SECTION_HEADING } from "@/ui/section-heading";

/** How much of the limits that everybody shares is used up. */
export function AiSpending({ spent, caps }: Pick<AiOverview, "spent" | "caps">) {
  const t = useTranslations("ai");
  const locale = useLocale();
  const lines = [
    { name: t("month"), spent: spent.month, cap: caps.globalMonth },
    { name: t("extraction"), spent: spent.extractionDay, cap: caps.extractionDay },
    { name: t("guests"), spent: spent.guestPool, cap: caps.guestPool },
  ];
  return (
    <div>
      <h2 className={`${SECTION_HEADING} mb-1`}>{t("spent")}</h2>
      <dl className="divide-y divide-line-soft">
        {lines.map((line) => (
          <div key={line.name} className="flex flex-wrap justify-between gap-x-4 py-2">
            <dt>{line.name}</dt>
            <dd className="font-semibold">
              {t("ofCap", {
                spent: formatDollars(line.spent, locale),
                cap: formatDollars(line.cap, locale),
              })}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
