"use client";

import type { Move, SavedJobs } from "@jobdash/core";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { RowButton, RowPageLink } from "@/features/jobs/components/job-rows";
import { Button, buttonClass } from "@/ui/button";
import type { CvChoice } from "./cv-select";
import { MarkSent } from "./mark-sent";
import { Postmark, usePostmarkLabel } from "./postmark";
import { useSaving } from "./saving";
import { LastStop, TrackingStrip } from "./tracking-strip";

export type SavedJob = SavedJobs["jobs"][number];
export type SentJob = SavedJobs["sent"][number];
/** For the panel, which shows all that happened. */
export type SentWithHistory = SentJob & { history: Move[] };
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
        await remove(saved.id, () => button.current?.focus(), { opener: button });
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
  const position = saved?.position ?? null;
  const postmark = saved && position !== null ? labelOf(saved.savedAt, position) : t("stamp");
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
      {saved && position !== null ? (
        <Postmark
          savedAt={saved.savedAt}
          position={position}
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

/** In a row of Search, for a job that was sent: where it stands, which leads to the application. */
export function SentInRow({ sent, title }: { sent: SentJob; title: string }) {
  const t = useTranslations("applications");
  return (
    <RowPageLink
      job={sent.jobId}
      href={`/applications/${sent.id}`}
      className="inline-block rounded-control px-1.5 py-1 hover:bg-hover"
    >
      <LastStop status={sent.status} on={sent.since} />
      <span className="sr-only">. {t("viewTitled", { title })}</span>
    </RowPageLink>
  );
}

type PanelProps = Props & {
  company: string;
  /** Null until it is sent. */
  sent: SentWithHistory | null;
  cvs: CvChoice[];
  children?: ReactNode;
};

/**
 * In the detail panel, beside `children`: the postmark with the yellow button to save and the one to
 * mark as sent, or for a job that was sent, its strip and the way to its application.
 */
export function SaveInPanel({ children, company, sent, cvs, ...props }: PanelProps) {
  const { jobId, title, saved } = props;
  const t = useTranslations("applyNext");
  const tSent = useTranslations("applications");
  const { button, isBusy, isNew, toggle } = useSaveToggle(props);
  const view = useRef<HTMLAnchorElement>(null);
  /** What was pressed goes when the page is read again, so the focus moves to what takes its place. */
  const focusNext = useRef(false);
  useEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    (view.current ?? button.current)?.focus();
  }, [sent, button]);
  const position = saved?.position ?? null;
  if (sent)
    return (
      <>
        <div className="mt-[18px] border-t border-line-soft pt-3.5">
          <TrackingStrip history={sent.history} isFolded />
        </div>
        <div className="mt-3.5 flex flex-wrap gap-2.5">
          <Link ref={view} href={`/applications/${sent.id}`} className={buttonClass()}>
            {tSent("view")}
          </Link>
          {children}
        </div>
      </>
    );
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
        <MarkSent
          target={{ jobId }}
          title={title}
          company={company}
          cvs={cvs}
          onSent={() => {
            focusNext.current = true;
          }}
          onUndone={() => {
            focusNext.current = true;
          }}
        />
      </div>
    </>
  );
}
