import type { CvLimits, CvSkill, MarketFit, SkillOption } from "@jobdash/core";
import type { CvSkillInput } from "@jobdash/core/schemas";
import { useTranslations } from "next-intl";
import { FIT_SKILLS } from "@jobdash/core/fit";
import { useMemo, useRef, useState } from "react";
import { SECTION_HEADING } from "@/ui/section-heading";
import { SkillPicker } from "./skill-picker";
import { SkillRow } from "./skill-row";

type Props = {
  skills: CvSkill[];
  /** Their ids. */
  onCv: ReadonlySet<number>;
  /** The skills go by the demand of its jobs, when there are enough. */
  market: MarketFit;
  options: SkillOption[];
  /** The CV's, not the page's. */
  language: "en" | "it";
  limits: CvLimits;
  setSkills: (update: (skills: CvSkill[]) => CvSkill[]) => void;
  /** What to save. A skill that is null was removed. */
  onEdit: (skills: Map<number, CvSkillInput | null>) => void;
  autoFocus: boolean;
};

/** The skills and languages of a CV, with the field that adds them. */
export function CvSkills(props: Props) {
  const { skills, onCv, market, options, language, limits, setSkills, onEdit, autoFocus } = props;
  const t = useTranslations("cvs");
  const [lastRemoved, setLastRemoved] = useState("");
  const list = useRef<HTMLDivElement>(null);

  /** What the market asks for: the share of jobs, and the place in the order of demand. */
  const asked = useMemo(
    () =>
      market.status === "ok"
        ? new Map(
            market.skills.map(({ id, share }, index) => [
              id,
              { share, rank: index + 1, isCounted: index < FIT_SKILLS },
            ]),
          )
        : null,
    [market],
  );
  const rankOf = ({ skillId }: CvSkill) => asked?.get(skillId)?.rank ?? Number.MAX_SAFE_INTEGER;
  const sorted = skills.toSorted(
    (a, b) => rankOf(a) - rankOf(b) || a.label[language].localeCompare(b.label[language]),
  );
  const groups = [
    { title: t("skillsOnly"), rows: sorted.filter((one) => !one.isLanguage) },
    { title: t("languages"), rows: sorted.filter((one) => one.isLanguage) },
  ].filter(({ rows }) => rows.length > 0);
  const inOrder = groups.flatMap(({ rows }) => rows);
  const isFull = skills.length >= limits.skills;

  const change = (skill: CvSkill) => {
    const { skillId, years, level } = skill;
    setSkills((all) => all.map((one) => (one.skillId === skillId ? skill : one)));
    onEdit(new Map([[skillId, { skillId, years, level }]]));
  };
  const add = (skillId: number) => {
    const option = options.find(({ id }) => id === skillId);
    if (!option) return;
    const { label, isLanguage } = option;
    const added = { skillId, years: null, level: null };
    setSkills((all) => [...all, { ...added, label, isLanguage, isRetired: false }]);
    setLastRemoved("");
    onEdit(new Map([[skillId, added]]));
  };
  const remove = ({ skillId, label }: CvSkill) => {
    const index = inOrder.findIndex((one) => one.skillId === skillId);
    const next = inOrder[index + 1] ?? inOrder[index - 1];
    // The button that had the focus goes away: on to the next one, or back to the picker.
    const target = next ? `[data-remove="${next.skillId}"]` : "[role=combobox]";
    setSkills((all) => all.filter((one) => one.skillId !== skillId));
    setLastRemoved(label[language]);
    onEdit(new Map([[skillId, null]]));
    list.current?.querySelector<HTMLElement>(target)?.focus();
  };

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className={SECTION_HEADING}>{t("skills")}</h2>
        <p className="text-meta text-mute">
          {t("skillsOf", { count: skills.length, max: limits.skills })}
        </p>
      </div>
      <div ref={list}>
        <SkillPicker
          options={options}
          language={language}
          onCv={onCv}
          asked={asked}
          onAdd={add}
          isFull={isFull}
          autoFocus={autoFocus}
        />
        {isFull && <p className="mt-1.5 font-semibold">{t("skillsFull")}</p>}
        <p role="status" className="sr-only">
          {lastRemoved && t("removed", { skill: lastRemoved })}
        </p>
        {skills.length === 0 && <p className="mt-3.5 text-mute">{t("noSkills")}</p>}
        {groups.map(({ title, rows }) => (
          <div key={title} className="mt-4">
            <h3 className="border-b border-line pb-1 text-label font-semibold text-mute">
              {title}
            </h3>
            <ul>
              {rows.map((skill) => (
                <SkillRow
                  key={skill.skillId}
                  skill={skill}
                  name={skill.label[language]}
                  limits={limits}
                  demand={asked && (asked.get(skill.skillId) ?? "rare")}
                  onChange={change}
                  onRemove={() => {
                    remove(skill);
                  }}
                />
              ))}
            </ul>
          </div>
        ))}
        {skills.some(({ isLanguage }) => !isLanguage) && (
          <p className="mt-2.5 text-meta text-mute">{t("yearsHelp", { max: limits.years })}</p>
        )}
      </div>
    </section>
  );
}
