"use client";

import type { Changes, MarketSkill } from "@jobdash/core";
import { ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, startTransition, useId, useOptimistic, useState, type ReactNode } from "react";
import { SkillChip } from "@/features/jobs/components/skill-chips";
import { formatDay } from "@/i18n/format-date";
import { Button } from "@/ui/button";
import { addressOf, type Market } from "../address";
import { noon } from "../dates";
import { ChangeMark } from "./change-mark";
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
  /** How the shares changed in 90 days, or the day from which that can be said. */
  changes: Changes | null;
  /** The page's address, which names the skill that is open. */
  market: Market;
  /** What the server drew for that skill. */
  trend: ReactNode;
};

/** The skills a role's jobs ask for, in order of demand, each with the share of jobs that do. */
export function SkillTable(props: Props) {
  const { title, skills, counted, isRequiredKnown, changes, market, trend } = props;
  const t = useTranslations("insights");
  const locale = useLocale() === "it" ? "it" : "en";
  const router = useRouter();
  const openId = market.skillId ?? null;
  const [shownId, showId] = useOptimistic(openId);
  const [showsAll, setShowsAll] = useState(
    () => skills.findIndex((skill) => skill.id === openId) >= FIRST_ON_PHONE,
  );
  const id = useId();
  const columns = isRequiredKnown ? 5 : 4;
  const flip = (skillId: number) => {
    const next = skillId === shownId ? null : skillId;
    startTransition(() => {
      showId(next);
      router.replace(addressOf({ ...market, skillId: next }), { scroll: false });
    });
  };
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
            <th scope="col" className={`${HEAD} w-px text-right whitespace-nowrap max-md:hidden`}>
              {changes?.from ? (
                t("changeFrom", { day: formatDay(noon(changes.from), locale) })
              ) : (
                <>
                  <span aria-hidden>{t("change")}</span>
                  <span className="sr-only">{t("changeFull")}</span>
                </>
              )}
            </th>
          </tr>
        </thead>
        <tbody>
          {skills.map((skill, index) => (
            <Fragment key={skill.id}>
              {index === counted && (
                <tr className={hidden(index)}>
                  <td
                    colSpan={columns}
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
                  <button
                    type="button"
                    aria-expanded={skill.id === shownId}
                    aria-controls={skill.id === shownId ? `${id}-trend` : undefined}
                    onClick={() => {
                      flip(skill.id);
                    }}
                    className="-ml-1 inline-flex min-h-6 items-center gap-1 rounded-chip px-1 text-left font-semibold hover:bg-hover"
                  >
                    <ChevronRight
                      aria-hidden
                      size={14}
                      className={`flex-none text-mute ${skill.id === shownId ? "rotate-90" : ""}`}
                    />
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
                  </button>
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
                <td className={`${CELL} text-right max-md:hidden`}>
                  <ChangeMark change={changes?.from === null ? changes.of[skill.id] : undefined} />
                </td>
              </tr>
              {skill.id === shownId && (
                <tr id={`${id}-trend`} className={`group ${hidden(index)}`}>
                  <td
                    colSpan={columns}
                    className="border-b border-line-soft bg-hover px-2.5 py-3.5 group-last:border-b-0 md:px-4"
                  >
                    {skill.id === openId ? trend : <p role="status">{t("loading")}</p>}
                  </td>
                </tr>
              )}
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
