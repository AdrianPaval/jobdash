import type { CvLimits, CvSkill } from "@jobdash/core";
import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

const CONTROL =
  "h-8 rounded-control border border-mute bg-sheet text-ink focus-visible:border-focus focus-visible:outline-1 focus-visible:outline-offset-0 phone:h-10";

/** The years that a text says: null for none, undefined when it isn't a whole number up to `max`. */
function readYears(text: string, max: number) {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  return /^\d{1,2}$/.test(trimmed) && Number(trimmed) <= max ? Number(trimmed) : undefined;
}

/** In how many jobs and projects a skill is tagged, and the years that the dates of those jobs come to. */
export type SkillUse = {
  roles: number;
  projects: number;
  suggested: { years: number; roles: number } | null;
};

type Props = {
  skill: CvSkill;
  /** In the CV's language. */
  name: string;
  limits: CvLimits;
  /** How many of the target role's jobs ask for it. "rare" is below the 50 most requested. Null is not known. */
  demand: { share: number; isCounted: boolean } | "rare" | null;
  /** Null for a language, and when the CV's text can't be read. */
  use: SkillUse | null;
  onChange: (skill: CvSkill) => void;
  onRemove: () => void;
};

/** A skill on the CV, with its years, or its level when it is a spoken language. */
export function SkillRow({ skill, name, limits, demand, use, onChange, onRemove }: Props) {
  const t = useTranslations("cvs");
  const errorId = useId();
  const hintId = useId();
  const box = useRef<HTMLInputElement>(null);
  const [years, setYears] = useState(String(skill.years ?? ""));
  const isWrong = readYears(years, limits.years) === undefined;
  const suggested = use?.suggested ?? null;
  const differs = suggested !== null && skill.years !== null && skill.years !== suggested.years;
  const tags = use ? use.roles + use.projects : 0;
  const removeText = t("remove", { skill: name });
  const removeLabel =
    tags > 0 ? `${removeText}. ${t("use.removeTags", { count: tags })}` : removeText;
  return (
    <li className="group flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line-soft py-1.5 last:border-0">
      <span
        className={`flex min-w-0 flex-1 flex-wrap items-center gap-1.5 ${demand ? "max-sm:basis-full" : ""}`}
      >
        <span className="inline-flex min-w-0 items-center gap-1 rounded-chip border border-ok-line bg-ok-bg px-[7px] text-label font-semibold text-ok">
          <Check aria-hidden size={13} className="flex-none" />
          <span className="[overflow-wrap:anywhere]">{name}</span>
        </span>
        {skill.isRetired && (
          <>
            <span className="rounded-tag border border-dashed border-mute px-1 text-tag text-mute">
              {t("retired")}
            </span>
            <span className="text-meta text-mute">{t("retiredHelp")}</span>
          </>
        )}
      </span>
      {demand && <Demand demand={demand} />}
      {skill.isLanguage ? (
        <select
          aria-label={t("level", { skill: name })}
          value={skill.level ?? ""}
          onChange={({ target }) => {
            const level = limits.levels.find((one) => one === target.value) ?? null;
            onChange({ ...skill, level });
          }}
          className={`${CONTROL} px-1.5`}
        >
          <option value="">{t("noLevel")}</option>
          {limits.levels.map((level) => (
            <option key={level} value={level}>
              {level === "native" ? t("native") : level}
            </option>
          ))}
        </select>
      ) : (
        <span className="flex items-center gap-1.5">
          <input
            ref={box}
            aria-label={t("years", { skill: name })}
            aria-invalid={isWrong}
            aria-describedby={isWrong ? errorId : differs ? hintId : undefined}
            inputMode="numeric"
            maxLength={3}
            autoComplete="off"
            value={years}
            onChange={({ target }) => {
              setYears(target.value);
              const read = readYears(target.value, limits.years);
              if (read !== undefined && read !== skill.years) onChange({ ...skill, years: read });
            }}
            className={`${CONTROL} w-12 px-2 text-right aria-invalid:border-2 aria-invalid:border-ink`}
          />
          <span aria-hidden className="text-meta text-mute">
            {t("y")}
          </span>
        </span>
      )}
      <button
        type="button"
        data-remove={skill.skillId}
        onClick={onRemove}
        title={tags > 0 ? t("use.removeTags", { count: tags }) : undefined}
        className="grid size-8 flex-none place-items-center rounded-control text-mute hover:bg-hover hover:text-ink phone:size-10"
      >
        <X aria-hidden size={16} />
        <span className="sr-only">{removeLabel}</span>
      </button>
      {isWrong && (
        <p id={errorId} className="w-full text-right text-meta font-semibold">
          {t("yearsWrong", { max: limits.years })}
        </p>
      )}
      {use && (
        <div className="flex min-h-6 w-full flex-wrap items-center justify-between gap-x-2.5 gap-y-1 text-meta text-mute">
          <span>
            {tags > 0
              ? t("use.usedIn", { roles: use.roles, projects: use.projects })
              : t("use.none")}
          </span>
          {suggested && skill.years === null && !isWrong && (
            <button
              type="button"
              onClick={() => {
                // The button goes away, and its number is here now.
                box.current?.focus();
                setYears(String(suggested.years));
                onChange({ ...skill, years: suggested.years });
              }}
              className="min-h-6 rounded-chip border border-dashed border-mute px-1.5 font-semibold text-ink hover:bg-hover phone:min-h-10"
            >
              {t("use.suggest", suggested)}
            </button>
          )}
          {differs && (
            <span id={hintId} className="hidden group-focus-within:inline">
              {t("use.differs", suggested)}
            </span>
          )}
        </div>
      )}
    </li>
  );
}

/** In a column of its own, so that the bars start at the same place. On a phone it goes below the name. */
function Demand({ demand }: { demand: NonNullable<Props["demand"]> }) {
  const t = useTranslations("cvs.fit");
  if (demand === "rare")
    return (
      <span title={t("rare")} className="w-[104px] flex-none text-label text-mute max-sm:flex-1">
        <span aria-hidden>–</span>
        <span className="sr-only">{t("rare")}</span>
      </span>
    );
  const { share, isCounted } = demand;
  return (
    <span className="w-[104px] flex-none text-label max-sm:flex-1">
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="h-2 w-[60px] flex-none">
          <span
            className="block h-2 min-w-[2px] rounded-r-chip bg-chart-1"
            style={{ width: `${share * 100}%` }}
          />
        </span>
        <span className="sr-only">{t("askedIn")} </span>
        <b className="font-semibold">{t("percent", { share })}</b>
      </span>
      {isCounted && <span className="block text-tag text-mute">{t("top")}</span>}
    </span>
  );
}
