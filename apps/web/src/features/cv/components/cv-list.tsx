import type { CvSummary, MarketFit, Scope } from "@jobdash/core";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { scopeName } from "@/features/jobs/address";
import { formatTime } from "@/i18n/format-date";
import { CvTags } from "./cv-tags";
import { DeleteCv } from "./delete-cv";
import { MakeActive } from "./make-active";

type Props = {
  cvs: CvSummary[];
  /** The IDs of those whose text can't be read. */
  damaged: string[];
  /** By the CV's id. A CV that has no figure isn't there, or says why. */
  fits: ReadonlyMap<string, MarketFit>;
  scope: Scope;
};

export function CvList({ cvs, damaged, fits, scope }: Props) {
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
              <CvTags language={language} isActive={isActive} isDamaged={damaged.includes(id)} />
            </h2>
            <p className="mt-0.5 text-meta text-mute">
              {[
                role?.[locale === "it" ? "it" : "en"] ?? t("noRole"),
                t("skillCount", { count: skillCount }),
                t("lastEdited", { when: formatTime(updatedAt, locale) }),
              ].join(" · ")}
            </p>
            <FitLine market={fits.get(id)} scope={scope} />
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

/** Only a figure: the CV's own page says why there is none. */
function FitLine({ market, scope }: { market: MarketFit | undefined; scope: Scope }) {
  const t = useTranslations("cvs.fit");
  const insights = useTranslations("insights");
  if (market?.status !== "ok") return null;
  return (
    <p className="mt-0.5 text-meta">
      {t.rich("line", {
        share: market.fit.percent / 100,
        where: insights(`where.${scopeName(scope)}`),
        b: (chunks) => <b className="font-semibold">{chunks}</b>,
      })}
    </p>
  );
}
