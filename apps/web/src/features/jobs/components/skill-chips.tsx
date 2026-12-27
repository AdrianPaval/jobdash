import type { JobRow } from "@jobdash/core";
import { useLocale, useTranslations } from "next-intl";

type Props = {
  skills: JobRow["skills"];
  /** How many to show. The rest become a number. All of them if it is left out. */
  max?: number;
};

/** What a job asks for, in the language of the interface. Without a CV, no skill is held or missing. */
export function SkillChips({ skills, max = skills.length }: Props) {
  const t = useTranslations("jobs");
  const locale = useLocale() === "it" ? "it" : "en";
  if (skills.length === 0) return null;
  const others = skills.length - max;
  return (
    <ul aria-label={t("skills")} className="flex flex-wrap items-center gap-1 text-label text-mute">
      {skills.slice(0, max).map(({ slug, label }) => (
        <li
          key={slug}
          className="rounded-chip border border-dashed border-line px-[7px] leading-[18px]"
        >
          {label[locale]}
        </li>
      ))}
      {others > 0 && (
        <li className="px-0.5 leading-[18px]">
          <span aria-hidden>+{others}</span>
          <span className="sr-only">{t("moreSkills", { count: others })}</span>
        </li>
      )}
    </ul>
  );
}
