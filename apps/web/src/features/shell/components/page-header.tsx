import { useTranslations } from "next-intl";

/** A page's title. Between 768 and 1279px it also names the active CV, which the icon rail can't. */
export function PageHeader({ title }: { title: string }) {
  const t = useTranslations("shell");
  return (
    <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-x-4">
      <h1 className="font-display text-[22px] leading-[1.2] font-bold tracking-[-0.005em] md:text-headline">
        {title}
      </h1>
      <p className="hidden text-meta text-mute md:block xl:hidden">
        {t("activeCv")}: <span className="font-semibold text-ink">{t("noCv")}</span>
      </p>
    </div>
  );
}
