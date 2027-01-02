"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { SaveStatus } from "@/features/autosave/save-status";
import { createSaver, type SaveStatus as Status } from "@/features/autosave/saver";
import { useLeaveGuard } from "@/features/autosave/use-leave-guard";
import { SECTION_HEADING } from "@/ui/section-heading";
import { setNotes } from "../actions";

type Props = {
  id: string;
  notes: string;
  /** How many characters fit. */
  max: number;
};

/** The counter shows from this share of `max` on. */
const NEARLY = 0.8;

/** The notes on an application. They are plain text and save by themselves. */
export function Notes({ id, notes, max }: Props) {
  const t = useTranslations();
  const fieldId = useId();
  const [text, setText] = useState(notes);
  const [status, setStatus] = useState<Status>({ is: "idle" });
  const [saver] = useState(() =>
    createSaver({
      save: (changed: string) => setNotes({ id, notes: changed }),
      merge: (_, newer) => newer,
      onStatus: setStatus,
    }),
  );
  useLeaveGuard(saver, t("cvs.leaveUnsaved"));
  return (
    <section className="rounded-sheet border border-line bg-sheet px-[18px] py-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className={SECTION_HEADING}>
          <label htmlFor={fieldId}>{t("applications.notes")}</label>
        </h2>
        <SaveStatus status={status} />
      </div>
      {/* As big as what is in it: the box holds the same text, unseen, and the field lies over that. */}
      <div
        data-text={text}
        className="relative grid min-h-28 max-w-[75ch] px-3 py-[9px] [overflow-wrap:anywhere] whitespace-pre-wrap before:invisible before:content-[attr(data-text)_'\\200b']"
      >
        <textarea
          id={fieldId}
          aria-describedby={`${fieldId}-hint`}
          maxLength={max}
          value={text}
          onChange={({ target: { value } }) => {
            setText(value);
            saver.edit(value);
          }}
          className="absolute inset-0 size-full resize-none overflow-hidden rounded-control border border-mute bg-sheet px-[11px] py-2 [overflow-wrap:anywhere] whitespace-pre-wrap text-ink focus-visible:border-focus focus-visible:outline-1 focus-visible:outline-offset-0"
        />
      </div>
      {text.length >= max * NEARLY && (
        <p className="mt-1 text-meta font-semibold">
          {t("applications.notesCount", { count: text.length, max })}
        </p>
      )}
      <p id={`${fieldId}-hint`} className="mt-1.5 max-w-[75ch] text-meta text-mute">
        {t("applications.notesHint")}
      </p>
    </section>
  );
}
