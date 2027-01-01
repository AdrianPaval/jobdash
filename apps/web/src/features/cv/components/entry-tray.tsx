import type { CvLimits } from "@jobdash/core";
import { ArrowDown, ArrowDownWideNarrow, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Field } from "@/ui/field";
import { EntryTags, type TagTools } from "./entry-tags";
import { fieldOf, readUrl, SHAPES, type DateProblem, type Entry, type Section } from "../entries";

type DateField = "start" | "end";
export type TrayField = DateField | "url" | "tags";

type Props = {
  section: Section;
  entry: Entry;
  title: string;
  index: number;
  count: number;
  problem: DateProblem | null;
  limits: CvLimits["entry"];
  tags: TagTools;
  hasTagsPrinted: boolean;
  idOf: (field: TrayField) => string;
  onChange: (changes: Partial<Entry>) => void;
  onOngoing: (isOngoing: boolean) => void;
  onAddHighlight: () => void;
  onMove: (by: -1 | 1) => void;
  onSort: () => void;
  onRemove: () => void;
  onTyping: (isTyping: boolean) => void;
};

const ARROW =
  "grid h-7 w-8 place-items-center rounded-control border border-line bg-sheet hover:bg-hover aria-disabled:cursor-default aria-disabled:text-mute aria-disabled:opacity-60";

/** What belongs to an entry but isn't typed on the page. It never prints, so it doesn't look like paper. */
export function EntryTray(props: Props) {
  const { section, entry, title, index, count, problem, limits, idOf } = props;
  const { onChange, onOngoing, onAddHighlight, onMove, onSort, onRemove } = props;
  const { hasHighlights, hasLocation, hasUrl, hasTags } = SHAPES[section];
  const isCertification = section === "certifications";
  const t = useTranslations("cvs.entry");
  const tSection = useTranslations("cvs.section");
  const messageId = useId();
  const [typing, setTyping] = useState<TrayField | null>(null);
  /** While something is typed, nothing is wrong with it yet. */
  const watch = (name: TrayField) => ({
    onFocus: () => {
      setTyping(name);
      props.onTyping(true);
    },
    onBlur: () => {
      setTyping(null);
      props.onTyping(false);
    },
  });
  const wrong = typing === "start" || typing === "end" ? null : fieldOf(problem);
  const isUrlWrong = typing !== "url" && readUrl(entry.urlText, limits.url) === undefined;
  const problemText = (found: DateProblem) => {
    if (found === "endMissing")
      return isCertification
        ? ""
        : t("problem.endMissing", { ongoing: tSection(`${section}.ongoing`) });
    if (isCertification && found === "start") return t("problem.issued");
    if (isCertification && found === "startFuture") return t("problem.issuedFuture");
    return t(`problem.${found}`);
  };
  const dateField = (name: DateField) => (
    <Field
      id={idOf(name)}
      label={t(name === "start" && isCertification ? "issued" : name)}
      value={name === "start" ? entry.startText : entry.endText}
      maxLength={10}
      autoComplete="off"
      aria-describedby={messageId}
      aria-invalid={wrong === name}
      onChange={({ target }) => {
        onChange(name === "start" ? { startText: target.value } : { endText: target.value });
      }}
      {...watch(name)}
    />
  );
  return (
    <div
      role="group"
      aria-label={t("details", { entry: title })}
      className="@container mt-1.5 rounded-b-control border-t border-line bg-ground p-3 text-left font-ui text-body"
    >
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-label={t("up", { entry: title })}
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
          aria-label={t("down", { entry: title })}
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
        {hasHighlights && entry.highlights.length < limits.highlights && (
          <Button size="small" onClick={onAddHighlight}>
            <Plus aria-hidden size={16} />
            {t("addHighlight")}
          </Button>
        )}
        {entry.highlights.length >= limits.highlights && (
          <span className="text-meta text-mute">
            {t("highlightsFull", { max: limits.highlights })}
          </span>
        )}
      </div>
      <div className="grid gap-x-4 gap-y-2 @2xs:grid-cols-2">
        {dateField("start")}
        {isCertification ? null : entry.isOngoing ? (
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
        {wrong && problem ? problemText(problem) : t("dateHelp")}
      </p>
      <div className="mt-2 grid gap-3">
        {!isCertification && (
          <Checkbox
            label={tSection(`${section}.ongoing`)}
            checked={entry.isOngoing}
            onChange={({ target }) => {
              onOngoing(target.checked);
            }}
          />
        )}
        {hasLocation && (
          <Field
            label={t("location")}
            value={entry.location}
            maxLength={limits.location}
            autoComplete="off"
            onChange={({ target }) => {
              onChange({ location: target.value });
            }}
          />
        )}
        {hasUrl && (
          <Field
            id={idOf("url")}
            label={t("url")}
            help={t("urlHelp")}
            error={isUrlWrong ? t("urlWrong") : undefined}
            value={entry.urlText}
            maxLength={limits.url}
            inputMode="url"
            autoComplete="off"
            onChange={({ target }) => {
              onChange({ urlText: target.value });
            }}
            {...watch("url")}
          />
        )}
        {hasTags && (
          <EntryTags
            id={idOf("tags")}
            tagged={entry.skillIds}
            max={limits.tags}
            tools={props.tags}
            onChange={(skillIds) => {
              onChange({ skillIds });
            }}
          />
        )}
      </div>
      <p className="mt-2 text-meta text-mute">
        {t(hasTags && !props.hasTagsPrinted ? "notPrintedTags" : "notPrinted")}
      </p>
    </div>
  );
}
