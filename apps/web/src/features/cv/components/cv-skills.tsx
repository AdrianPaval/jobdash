import type { CvLimits, CvSkill, SkillOption } from "@jobdash/core";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { SECTION_HEADING } from "@/ui/section-heading";
import { SkillPicker } from "./skill-picker";
import { SkillRow, type SkillUse } from "./skill-row";
import type { Asked } from "../use-market";

type Props = {
  skills: CvSkill[];
  /** Their ids. */
  onCv: ReadonlySet<number>;
  /** They go by the demand in the target role's jobs, when there are enough. */
  asked: Asked | null;
  /** Where a skill was used. Null when the CV's text can't be read. */
  usageOf: ((skillId: number) => SkillUse) | null;
  options: SkillOption[];
  /** The CV's, not the page's. */
  language: "en" | "it";
  limits: CvLimits;
  onAdd: (skillId: number) => void;
  onChange: (skill: CvSkill) => void;
  onRemove: (skillId: number) => void;
  autoFocus: boolean;
};

/** The skills and languages of a CV, with the field that adds them. */
export function CvSkills(props: Props) {
  const { skills, onCv, asked, usageOf, options, language, limits, autoFocus } = props;
  const t = useTranslations("cvs");
  const [lastRemoved, setLastRemoved] = useState("");
  const list = useRef<HTMLDivElement>(null);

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

  const remove = ({ skillId, label }: CvSkill) => {
    const index = inOrder.findIndex((one) => one.skillId === skillId);
    const next = inOrder[index + 1] ?? inOrder[index - 1];
    // The button that had the focus goes away: on to the next one, or back to the picker.
    const target = next ? `[data-remove="${next.skillId}"]` : "[role=combobox]";
    props.onRemove(skillId);
    setLastRemoved(label[language]);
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
          picked={onCv}
          asked={asked}
          onAdd={(skillId) => {
            setLastRemoved("");
            props.onAdd(skillId);
          }}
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
                  use={skill.isLanguage || !usageOf ? null : usageOf(skill.skillId)}
                  onChange={props.onChange}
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
