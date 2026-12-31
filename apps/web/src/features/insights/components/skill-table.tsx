"use client";

import type { MarketSkill } from "@jobdash/core";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, useId, useState } from "react";
import { SkillChip } from "@/features/jobs/components/skill-chips";
import { Button } from "@/ui/button";
import { ThinMark } from "./thin-mark";

/** How many rows show at first, on a phone and elsewhere. */
const FIRST_ON_PHONE = 10;
const FIRST = 15;

const HEAD =
  "border-b border-line px-1.5 pb-2 text-left text-label font-semibold text-mute md:px-2.5";
const CELL = "border-b border-line-soft px-1.5 py-[7px] group-last:border-b-0 md:px-2.5";

type Props = {
  title: string;
  skills: MarketSkill[];
  /** How many of them market fit counts. Without it, they aren't compared with a CV. */
  counted?: number | undefined;
  /** Without it, nothing is said about what is required: no job of the pool tells. */
  isRequiredKnown: boolean;
};

/** The skills a role's jobs ask for, in order of demand, each with the share of jobs that do. */
export function SkillTable({ title, skills, counted, isRequiredKnown }: Props) {
  const t = useTranslations("insights");
  const locale = useLocale() === "it" ? "it" : "en";
  const [showsAll, setShowsAll] = useState(false);
  const id = useId();
  const hidden = (index: number) =>
    showsAll || index < FIRST_ON_PHONE ? "" : index < FIRST ? "max-md:hidden" : "hidden";
  return (
    <>
      {isRequiredKnown && <Key />}
      <table id={id} className="w-full border-separate border-spacing-0">
        <caption className="sr-only">{title}</caption>
        <thead>
          <tr>
            <th scope="col" className={`${HEAD} w-[2.4em] text-right`}>
              <span aria-hidden>#</span>
              <span className="sr-only">{t("rank")}</span>
            </th>
            <th scope="col" className={HEAD}>
              {t("skill")}
            </th>
            <th scope="col" className={`${HEAD} w-[45%]`}>
              {t("askedIn")}
            </th>
            {isRequiredKnown && (
              <th scope="col" className={`${HEAD} w-px text-right`}>
                {t("required")}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {skills.map((skill, index) => (
            <Fragment key={skill.id}>
              {index === counted && (
                <tr className={hidden(index)}>
                  <td
                    colSpan={isRequiredKnown ? 4 : 3}
                    className="border-b border-line-soft bg-hover px-1.5 py-[7px] text-meta md:px-2.5"
                  >
                    {t("countedAbove")}
                  </td>
                </tr>
              )}
              <tr className={`group ${hidden(index)}`}>
                <td className={`${CELL} text-right text-mute`}>{index + 1}</td>
                <th
                  scope="row"
                  className={`${CELL} text-left font-semibold [overflow-wrap:anywhere]`}
                >
                  {counted === undefined ? (
                    skill.label[locale]
                  ) : (
                    <SkillChip as="span" state={skill.isOnCv ? "onCv" : "missing"}>
                      <span>
                        {skill.label[locale]}
                        <span className="sr-only">, {t(skill.isOnCv ? "held" : "missing")}</span>
                      </span>
                    </SkillChip>
                  )}
                </th>
                <td className={CELL}>
                  <span className="flex items-center gap-2">
                    <Bar skill={skill} isRequiredKnown={isRequiredKnown} />
                    <span className="w-[3em] flex-none text-right font-bold">
                      {t("percent", { share: skill.share })}
                    </span>
                  </span>
                </td>
                {isRequiredKnown && (
                  <td className={`${CELL} text-right`}>
                    {skill.required.status === "ok" ? (
                      t("percent", { share: skill.required.value })
                    ) : (
                      <ThinMark n={skill.required.n} />
                    )}
                  </td>
                )}
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
      {skills.length > FIRST_ON_PHONE && (
        <Button
          size="small"
          aria-expanded={showsAll}
          aria-controls={id}
          className={`mt-3 ${skills.length > FIRST ? "" : "md:hidden"}`}
          onClick={() => {
            setShowsAll(!showsAll);
          }}
        >
          {showsAll ? t("showFewer") : t("showAll", { count: skills.length })}
        </Button>
      )}
    </>
  );
}

const percent = (share: number) => `${share * 100}%`;
const UNSPLIT = "border border-dashed border-mute bg-bar-other";

/** Its length is the share of jobs. It is split only where enough of them say what they require. */
function Bar({ skill, isRequiredKnown }: { skill: MarketSkill; isRequiredKnown: boolean }) {
  const { share, required } = skill;
  return (
    <span aria-hidden className="h-3 min-w-0 flex-[0_1_320px]">
      <span
        className={`flex h-3 min-w-[2px] overflow-hidden rounded-r-chip ${
          !isRequiredKnown ? "bg-chart-1" : required.status === "ok" ? "bg-bar-other" : UNSPLIT
        }`}
        style={{ width: percent(share) }}
      >
        {required.status === "ok" && required.value > 0 && (
          <span
            className="box-content border-r-2 border-sheet bg-bar-required"
            style={{ width: percent(required.value) }}
          />
        )}
      </span>
    </span>
  );
}

function Key() {
  const t = useTranslations("insights");
  const treatments = [
    ["keyRequired", "bg-bar-required"],
    ["keyOther", "bg-bar-other"],
    ["keyThin", UNSPLIT],
  ] as const;
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-label text-mute">
      {treatments.map(([name, look]) => (
        <li key={name} className="flex items-center gap-1.5">
          <span aria-hidden className={`h-3 w-4 flex-none rounded-tag ${look}`} />
          {t(name)}
        </li>
      ))}
    </ul>
  );
}
