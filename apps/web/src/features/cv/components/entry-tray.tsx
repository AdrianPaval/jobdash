import type { CvLimits } from "@jobdash/core";
import { ArrowDown, ArrowDownWideNarrow, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Field } from "@/ui/field";
import { fieldOf, type DateProblem, type Job } from "../jobs";

export type DateField = "start" | "end";

type Props = {
  job: Job;
  title: string;
  index: number;
  count: number;
  problem: DateProblem | null;
  limits: CvLimits["job"];
  idOf: (field: DateField) => string;
  onChange: (changes: Partial<Job>) => void;
  onOngoing: (isOngoing: boolean) => void;
  onAddHighlight: () => void;
  onMove: (by: -1 | 1) => void;
  onSort: () => void;
  onRemove: () => void;
  onDateFocus: (isTyping: boolean) => void;
};

const ARROW =
  "grid h-7 w-8 place-items-center rounded-control border border-line bg-sheet hover:bg-hover aria-disabled:cursor-default aria-disabled:text-mute aria-disabled:opacity-60";

/** What belongs to a job but isn't typed on the page. It never prints, so it doesn't look like paper. */
export function EntryTray(props: Props) {
  const { job, title, index, count, problem, limits, idOf } = props;
  const { onChange, onOngoing, onAddHighlight, onMove, onSort, onRemove, onDateFocus } = props;
  const t = useTranslations("cvs.job");
  const messageId = useId();
  const [typing, setTyping] = useState<DateField | null>(null);
  const wrong = typing === null ? fieldOf(problem) : null;
  const dateField = (name: DateField) => (
    <Field
      id={idOf(name)}
      label={t(name)}
      value={name === "start" ? job.startText : job.endText}
      maxLength={10}
      autoComplete="off"
      aria-describedby={messageId}
      aria-invalid={wrong === name}
      onChange={({ target }) => {
        onChange(name === "start" ? { startText: target.value } : { endText: target.value });
      }}
      onFocus={() => {
        setTyping(name);
        onDateFocus(true);
      }}
      onBlur={() => {
        setTyping(null);
        onDateFocus(false);
      }}
    />
  );
  return (
    <div
      role="group"
      aria-label={t("details", { job: title })}
      className="mt-1.5 rounded-b-control border-t border-line bg-ground p-3 font-ui text-body"
    >
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-label={t("up", { job: title })}
          aria-disabled={index === 0}
          onClick={() => {
            onMove(-1);
          }}
          className={ARROW}
        >
          <ArrowUp aria-hidden size={16} />
        </button>
        <button
          type="button"
          aria-label={t("down", { job: title })}
          aria-disabled={index === count - 1}
          onClick={() => {
            onMove(1);
          }}
          className={ARROW}
        >
          <ArrowDown aria-hidden size={16} />
        </button>
        <Button size="small" onClick={onRemove}>
          <Trash2 aria-hidden size={16} />
          {t("remove")}
        </Button>
        {count > 1 && (
          <Button size="small" onClick={onSort}>
            <ArrowDownWideNarrow aria-hidden size={16} />
            {t("sort")}
          </Button>
        )}
        {job.highlights.length < limits.highlights ? (
          <Button size="small" onClick={onAddHighlight}>
            <Plus aria-hidden size={16} />
            {t("addHighlight")}
          </Button>
        ) : (
          <span className="text-meta text-mute">
            {t("highlightsFull", { max: limits.highlights })}
          </span>
        )}
      </div>
      <div className="grid gap-x-4 sm:grid-cols-2">
        {dateField("start")}
        {job.isOngoing ? (
          <div>
            <p className="font-semibold">{t("end")}</p>
            <p className="mt-1 rounded-control border border-dashed border-mute px-3 py-[9px] text-mute">
              {t("present")}
            </p>
          </div>
        ) : (
          dateField("end")
        )}
      </div>
      {/* Always one line, so that what is under it stays where it is. */}
      <p
        id={messageId}
        role="status"
        className={`mt-1 min-h-5 text-meta ${wrong ? "font-semibold" : "text-mute"}`}
      >
        {wrong && problem ? t(`problem.${problem}`) : t("dateHelp")}
      </p>
      <div className="mt-2 grid gap-3">
        <Checkbox
          label={t("ongoing")}
          checked={job.isOngoing}
          onChange={({ target }) => {
            onOngoing(target.checked);
          }}
        />
        <Field
          label={t("location")}
          value={job.location}
          maxLength={limits.location}
          autoComplete="off"
          onChange={({ target }) => {
            onChange({ location: target.value });
          }}
        />
      </div>
      <p className="mt-2 text-meta text-mute">{t("notPrinted")}</p>
    </div>
  );
}
