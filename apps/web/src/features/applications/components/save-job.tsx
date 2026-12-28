"use client";

import type { SavedJobs } from "@jobdash/core";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { RowButton } from "@/features/jobs/components/job-rows";
import { Button } from "@/ui/button";
import { Postmark, usePostmarkLabel } from "./postmark";
import { useSaving } from "./saving";

export type SavedJob = SavedJobs["jobs"][number];
type Props = {
  jobId: number;
  title: string;
  /** Null until the job is saved. */
  saved: SavedJob | null;
};

function useSaveToggle({ jobId, saved }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const { save, remove } = useSaving();
  const [isBusy, start] = useTransition();
  const [isNew, setIsNew] = useState(false);
  const toggle = () => {
    if (isBusy) return;
    start(async () => {
      if (!saved) setIsNew((await save({ jobId })) !== null);
      else {
        setIsNew(false);
        await remove(saved.id, () => button.current?.focus());
      }
    });
  };
  return { button, isBusy, isNew, toggle };
}

/** In a row of Search: a plain button to save the job, then the postmark, which removes it again. */
export function SaveInRow(props: Props) {
  const { jobId, title, saved } = props;
  const t = useTranslations("applyNext");
  const labelOf = usePostmarkLabel();
  const { button, isBusy, isNew, toggle } = useSaveToggle(props);
  const isListed = saved !== null && saved.position !== null;
  const postmark = isListed ? labelOf(saved.savedAt, saved.position ?? 0) : t("stamp");
  const label = saved ? t("removeJob", { postmark, title }) : t("saveJob", { title });
  return (
    <RowButton
      ref={button}
      job={jobId}
      aria-label={label}
      aria-busy={isBusy}
      title={saved ? t("removeFrom") : t("save")}
      onClick={toggle}
      className={`grid size-[38px] flex-none place-items-center aria-busy:opacity-60 ${
        saved
          ? "rounded-pill"
          : "rounded-control border border-line bg-sheet text-mute hover:bg-hover hover:text-ink"
      }`}
    >
      {isListed ? (
        <Postmark
          savedAt={saved.savedAt}
          position={saved.position ?? 0}
          size="row"
          isNew={isNew}
          isDecoration
        />
      ) : saved ? (
        <BookmarkCheck aria-hidden size={18} />
      ) : (
        <Bookmark aria-hidden size={18} />
      )}
    </RowButton>
  );
}

/** In the detail panel: the postmark, and under it the yellow button beside `children`. */
export function SaveInPanel({ children, ...props }: Props & { children?: ReactNode }) {
  const { saved } = props;
  const t = useTranslations("applyNext");
  const { button, isBusy, isNew, toggle } = useSaveToggle(props);
  const position = saved?.position ?? null;
  return (
    <>
      {saved && position !== null && (
        <div className="mt-3.5">
          <Postmark savedAt={saved.savedAt} position={position} size="panel" isNew={isNew} />
        </div>
      )}
      <div className="mt-3.5 flex flex-wrap gap-2.5">
        <Button
          ref={button}
          variant={saved ? "secondary" : "next"}
          aria-busy={isBusy}
          aria-label={
            saved && position !== null
              ? `${t("saved", { position })}. ${t("removeFrom")}`
              : undefined
          }
          onClick={toggle}
          className="aria-busy:opacity-60"
        >
          {saved ? <BookmarkCheck aria-hidden size={16} /> : <Bookmark aria-hidden size={16} />}
          {!saved ? t("save") : position === null ? t("removeFrom") : t("saved", { position })}
        </Button>
        {children}
      </div>
    </>
  );
}
