import type { CvSkill, SkillOption } from "@jobdash/core";
import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useMemo, useRef } from "react";
import type { Asked } from "../use-market";
import { SkillPicker } from "./skill-picker";

/** What tagging needs to know of the CV, the same for each of its entries. */
export type TagTools = {
  options: SkillOption[];
  skills: CvSkill[];
  onCv: ReadonlySet<number>;
  isCvFull: boolean;
  asked: Asked | null;
  /** The CV's. */
  language: "en" | "it";
  /** Puts a skill on the CV, if it isn't there yet. */
  onNewSkill: (skillId: number) => void;
};

type Props = {
  /** The field's. */
  id: string;
  tagged: number[];
  max: number;
  tools: TagTools;
  onChange: (skillIds: number[]) => void;
};

/** The skills that were used in a job or a project. One that the CV lacks is added to it as well. */
export function EntryTags({ id, tagged, max, tools, onChange }: Props) {
  const { options, skills, onCv, isCvFull, asked, language, onNewSkill } = tools;
  const t = useTranslations("cvs.tags");
  const tCvs = useTranslations("cvs");
  const helpId = useId();
  const list = useRef<HTMLUListElement>(null);
  const picked = useMemo(() => new Set(tagged), [tagged]);
  const withoutLanguages = useMemo(
    () => options.filter(({ isLanguage }) => !isLanguage),
    [options],
  );
  const isFull = tagged.length >= max;
  const shown = tagged.flatMap((skillId) => skills.find((one) => one.skillId === skillId) ?? []);

  const untag = (skillId: number) => {
    const index = shown.findIndex((one) => one.skillId === skillId);
    const next = shown[index + 1] ?? shown[index - 1];
    // The button that had the focus goes away.
    const target =
      next && list.current?.querySelector<HTMLElement>(`[data-untag="${next.skillId}"]`);
    (target ?? document.getElementById(id))?.focus();
    onChange(tagged.filter((one) => one !== skillId));
  };

  return (
    <div role="group" aria-label={t("title")}>
      <div className="mb-1 flex items-baseline justify-between gap-4">
        <p className="font-semibold">{t("title")}</p>
        <p className="text-meta text-mute">{tCvs("skillsOf", { count: tagged.length, max })}</p>
      </div>
      {shown.length > 0 && (
        <ul ref={list} className="mb-1.5 flex flex-wrap gap-1.5">
          {shown.map(({ skillId, label, isRetired }) => (
            <li
              key={skillId}
              className="inline-flex min-w-0 items-center gap-1 rounded-chip border border-ok-line bg-ok-bg pl-[7px] text-label font-semibold text-ok"
            >
              <Check aria-hidden size={13} className="flex-none" />
              <span className="[overflow-wrap:anywhere]">{label[language]}</span>
              {isRetired && (
                <span className="rounded-tag border border-dashed border-mute px-1 text-tag font-normal text-mute">
                  {tCvs("retired")}
                </span>
              )}
              <button
                type="button"
                data-untag={skillId}
                onClick={() => {
                  untag(skillId);
                }}
                className="grid size-6 flex-none place-items-center rounded-chip hover:bg-hover"
              >
                <X aria-hidden size={14} />
                <span className="sr-only">{t("remove", { skill: label[language] })}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <SkillPicker
        id={id}
        describedBy={helpId}
        options={withoutLanguages}
        language={language}
        picked={picked}
        onCv={onCv}
        asked={asked}
        isFull={isFull}
        isCvFull={isCvFull}
        onAdd={(skillId) => {
          onNewSkill(skillId);
          onChange([...tagged, skillId]);
        }}
      />
      <p id={helpId} className="mt-1 text-meta text-mute">
        {isFull ? t("full", { max }) : isCvFull ? t("cvFull") : t("help")}
      </p>
    </div>
  );
}
