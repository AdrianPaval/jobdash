import { useTranslations } from "next-intl";

/** Says that nothing on the page is real. Everywhere but in production. */
export function DemoLabel() {
  const t = useTranslations("shell");
  return (
    <span className="inline-block rounded-tag border border-dashed border-mute px-1.5 text-[12px] font-semibold text-ink">
      {t("demoData")}
    </span>
  );
}
