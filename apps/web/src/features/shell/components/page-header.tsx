import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ActiveCv } from "@/features/cv/components/active-cv";

type Props = {
  title: string;
  id?: string;
  /** What can be done on the page, at the end of the line. */
  action?: ReactNode;
};

/** A page's title. Between 768 and 1279px it also holds the active CV, which the icon rail can't. */
export async function PageHeader({ title, id, action }: Props) {
  const t = await getTranslations("shell");
  return (
    <div className="mb-3.5 flex flex-wrap items-baseline gap-x-4 gap-y-2">
      <h1
        id={id}
        tabIndex={id ? -1 : undefined} // with an ID, a script can move the focus to it
        className="mr-auto min-w-0 font-display text-[22px] leading-[1.2] font-bold tracking-[-0.005em] [overflow-wrap:anywhere] outline-none md:text-headline"
      >
        {title}
      </h1>
      <div className="hidden items-baseline gap-1.5 text-meta text-mute md:flex xl:hidden">
        <span aria-hidden>{t("activeCv")}:</span>
        <ActiveCv place="header" />
      </div>
      {action}
    </div>
  );
}
