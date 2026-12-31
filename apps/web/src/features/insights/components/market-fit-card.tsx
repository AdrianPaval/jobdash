import type { Fit, MarketInsights, MarketSkill } from "@jobdash/core";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { SkillChip } from "@/features/jobs/components/skill-chips";
import { SECTION_HEADING } from "@/ui/section-heading";

/** The rest are in the table below, and on the CV's own page. */
const GAPS = 6;

type Props = {
  cv: NonNullable<MarketInsights["cv"]>;
  fit: Fit;
  /** In order of demand. */
  skills: MarketSkill[];
};

/** How much of a role's market the active CV covers, and the most requested skills it lacks. */
export function MarketFitCard({ cv, fit, skills }: Props) {
  const t = useTranslations("insights");
  const locale = useLocale() === "it" ? "it" : "en";
  const gaps = skills.slice(0, fit.of).filter(({ isOnCv }) => !isOnCv);
  const others = gaps.length - GAPS;
  return (
    <section
      aria-labelledby="market-fit"
      className="mb-4 rounded-sheet border border-line bg-sheet px-3 pt-4 pb-3.5 md:px-[18px]"
    >
      <h2 id="market-fit" className={SECTION_HEADING}>
        {t("fit")}
      </h2>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2.5">
        <span className="font-display text-display font-bold">
          {t("percent", { share: fit.percent / 100 })}
        </span>
        <span>{t("fitCovers", { covered: fit.covered, of: fit.of })}</span>
      </p>
      {gaps.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <h3 id="gaps" className="text-meta font-semibold">
            {t("gaps")}
          </h3>
          <ul aria-labelledby="gaps" className="flex flex-wrap items-center gap-1 text-label">
            {gaps.slice(0, GAPS).map(({ id, label, share }) => (
              <SkillChip key={id} state="missing">
                {t("gap", { skill: label[locale], share })}
              </SkillChip>
            ))}
            {others > 0 && <li className="px-0.5 text-mute">{t("moreGaps", { count: others })}</li>}
          </ul>
        </div>
      )}
      <p className="mt-2.5 text-meta">
        <Link
          href={`/cvs/${cv.cvId}`}
          className="inline-block py-1 font-semibold [overflow-wrap:anywhere] underline underline-offset-2"
        >
          {t("openCv", { cv: cv.name })}
        </Link>
      </p>
    </section>
  );
}
