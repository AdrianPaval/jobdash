import { getTranslations } from "next-intl/server";
import { ActiveCv } from "@/features/cv/components/active-cv";

/** A page's title. Between 768 and 1279px it also holds the active CV, which the icon rail can't. */
export async function PageHeader({ title }: { title: string }) {
  const t = await getTranslations("shell");
  return (
    <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-x-4">
      <h1 className="min-w-0 font-display text-[22px] leading-[1.2] font-bold tracking-[-0.005em] [overflow-wrap:anywhere] md:text-headline">
        {title}
      </h1>
      <div className="hidden items-baseline gap-1.5 text-meta text-mute md:flex xl:hidden">
        <span aria-hidden>{t("activeCv")}:</span>
        <ActiveCv place="header" />
      </div>
    </div>
  );
}
