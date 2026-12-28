import type { JobRow } from "@jobdash/core";
import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";

/** Plain is for when there is no CV: then no skill is held or missing. */
type State = "onCv" | "missing" | "plain";

type ChipProps = { state: State; as?: "li" | "span"; children: ReactNode };

export function SkillChip({ state, as: Tag = "li", children }: ChipProps) {
  const isOnCv = state === "onCv";
  return (
    <Tag
      className={`inline-flex items-center gap-1 rounded-chip border border-dashed px-[7px] text-label leading-[18px] ${
        isOnCv ? "border-ok-line bg-ok-bg font-semibold text-ok" : "border-line text-mute"
      }`}
    >
      {isOnCv && <Check aria-hidden size={12} strokeWidth={3} className="flex-none" />}
      {children}
    </Tag>
  );
}

type Props = {
  skills: JobRow["skills"];
  /** Whether there is a CV to compare them with. */
  isMatched: boolean;
  /** How many to show. The rest become a number. All of them if it is left out. */
  max?: number;
};

/** What a job asks for, in the language of the interface. */
export function SkillChips({ skills, isMatched, max = skills.length }: Props) {
  const t = useTranslations("jobs");
  const locale = useLocale() === "it" ? "it" : "en";
  if (skills.length === 0) return null;
  const others = skills.length - max;
  return (
    <ul aria-label={t("skills")} className="flex flex-wrap items-center gap-1 text-label text-mute">
      {skills.slice(0, max).map(({ slug, label, isOnCv }) => (
        <SkillChip key={slug} state={!isMatched ? "plain" : isOnCv ? "onCv" : "missing"}>
          <span>
            {label[locale]}
            {isMatched && <span className="sr-only">, {t(isOnCv ? "held" : "missing")}</span>}
          </span>
        </SkillChip>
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
