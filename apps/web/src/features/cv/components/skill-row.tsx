import type { CvLimits, CvSkill } from "@jobdash/core";
import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

const CONTROL =
  "h-8 rounded-control border border-mute bg-sheet text-ink focus-visible:border-focus focus-visible:outline-1 focus-visible:outline-offset-0 phone:h-10";

/** The years that a text says: null for none, undefined when it isn't a whole number up to `max`. */
function readYears(text: string, max: number) {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  return /^\d{1,2}$/.test(trimmed) && Number(trimmed) <= max ? Number(trimmed) : undefined;
}

type Props = {
  skill: CvSkill;
  /** In the CV's language. */
  name: string;
  limits: CvLimits;
  /** How many of the target role's jobs ask for it. "rare" is below the 50 most requested. Null is not known. */
  demand: { share: number; isCounted: boolean } | "rare" | null;
  onChange: (skill: CvSkill) => void;
  onRemove: () => void;
};

/** A skill on the CV, with its years, or its level when it is a spoken language. */
export function SkillRow({ skill, name, limits, demand, onChange, onRemove }: Props) {
  const t = useTranslations("cvs");
  const errorId = useId();
  const [years, setYears] = useState(String(skill.years ?? ""));
  const isWrong = readYears(years, limits.years) === undefined;
  return (
    <li className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line-soft py-1.5 last:border-0">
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
            aria-label={t("years", { skill: name })}
            aria-invalid={isWrong}
            aria-describedby={isWrong ? errorId : undefined}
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
        className="grid size-8 flex-none place-items-center rounded-control text-mute hover:bg-hover hover:text-ink phone:size-10"
      >
        <X aria-hidden size={16} />
        <span className="sr-only">{t("remove", { skill: name })}</span>
      </button>
      {isWrong && (
        <p id={errorId} className="w-full text-right text-meta font-semibold">
          {t("yearsWrong", { max: limits.years })}
        </p>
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
