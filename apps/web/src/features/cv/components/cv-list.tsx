import type { CvSummary } from "@jobdash/core";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { formatTime } from "@/i18n/format-date";
import { CvTags } from "./cv-tags";
import { DeleteCv } from "./delete-cv";
import { MakeActive } from "./make-active";

export function CvList({ cvs }: { cvs: CvSummary[] }) {
  const t = useTranslations("cvs");
  const locale = useLocale();
  return (
    <ul className="flex max-w-[960px] flex-col gap-2">
      {cvs.map(({ id, name, language, isActive, role, skillCount, updatedAt }) => (
        <li
          key={id}
          className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-sheet border border-line bg-sheet px-4 py-3"
        >
          <div className="min-w-0 flex-[1_1_280px]">
            <h2 className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Link
                href={`/cvs/${id}`}
                className="inline-flex min-h-6 min-w-0 items-center text-row-title font-bold [overflow-wrap:anywhere] hover:underline"
              >
                {name}
              </Link>
              <CvTags language={language} isActive={isActive} />
            </h2>
            <p className="mt-0.5 text-meta text-mute">
              {[
                role?.[locale === "it" ? "it" : "en"] ?? t("noRole"),
                t("skillCount", { count: skillCount }),
                t("lastEdited", { when: formatTime(updatedAt, locale) }),
              ].join(" · ")}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {!isActive && <MakeActive id={id} name={name} done={t("nowActive", { name })} />}
            <DeleteCv id={id} name={name} />
          </div>
        </li>
      ))}
    </ul>
  );
}
