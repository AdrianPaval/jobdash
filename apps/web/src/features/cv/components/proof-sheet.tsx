"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { CircleAlert, Download, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/ui/button";
import { ToastOutlet, useToast } from "@/ui/toast";
import { downloadFile } from "../download-file";
import { pdfFileName } from "../file-name";
import type { PrintedCv } from "../print-cv";
import type { PrintWords, Template } from "./paper-page";

type Props = {
  id: string;
  /** The CV's own name, for the file of someone who hasn't written theirs. */
  name: string;
  cv: PrintedCv;
  template: Template;
  language: "en" | "it";
  words: PrintWords;
  /** What is still missing, in words. */
  checks: string[];
  isOpen: boolean;
  onClose: () => void;
  /** After it closed: back to the button, or on to the first thing that is missing. */
  onClosed: (isFixing: boolean) => void;
};

/** The exact PDF of a CV, to look at and download. It is made here, and never saved. */
export function ProofSheet({ isOpen, onClose, onClosed, ...props }: Props) {
  const isFixing = useRef(false);
  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(isOpenNow) => {
        if (!isOpenNow) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-scrim" />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onClosed(isFixing.current);
            isFixing.current = false;
          }}
          className="sheet-slide fixed inset-y-0 right-0 z-20 flex w-[min(640px,94vw)] flex-col bg-sheet pt-[env(safe-area-inset-top)] shadow-plane outline-none phone:w-full"
        >
          <Proof
            {...props}
            onClose={onClose}
            onFix={() => {
              isFixing.current = true;
              onClose();
            }}
          />
          <ToastOutlet />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type ProofProps = Omit<Props, "isOpen" | "onClosed"> & { onFix: () => void };
type Made = { file: Blob; pages: number | null };

function Proof({ id, name, cv, template, language, words, checks, onClose, onFix }: ProofProps) {
  const t = useTranslations("cvs");
  const showToast = useToast();
  const box = useRef<HTMLDivElement>(null);
  const [made, setMade] = useState<Made | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isAsked, setIsAsked] = useState(() => wasAsked(id));
  const isChecking = checks.length > 0 && !isAsked;
  const isReady = made !== null && made !== "failed";
  /** It can still change: the order of the skills follows the market, which may come in late. */
  const contents = JSON.stringify(cv);
  const fileName = pdfFileName(cv.fullName, name, language);

  useEffect(() => {
    const stop = new AbortController();
    const make = async () => {
      // Only now: no other page, and no visit without an export, downloads any of this.
      const [{ makePdf }, { showPages }] = await loadPdfCode();
      const file = await makePdf({ cv, template, language, words });
      if (stop.signal.aborted || !box.current) return;
      try {
        await showPages(file, box.current, {
          labelOf: (page, count) => t("export.page", { page, count }),
          signal: stop.signal,
          onFirstPage: (pages) => {
            setMade({ file, pages });
          },
        });
      } catch (error) {
        // The file is good: a browser that can't draw it can still save it.
        console.error(error);
        if (!stop.signal.aborted) setMade({ file, pages: null });
      }
    };
    make().catch((error: unknown) => {
      console.error(error);
      if (!stop.signal.aborted) setMade("failed");
    });
    return () => {
      stop.abort();
    };
    // By what it says: the CV is put together again each time the page behind the sheet is drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, contents]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-3 pr-3 pb-2.5 pl-[18px] phone:px-4">
        <Dialog.Title className="font-display text-title font-bold">
          {t("export.title")}
        </Dialog.Title>
        <p className="text-meta text-mute">
          {t(template)} · {language.toUpperCase()}
        </p>
        <Button
          variant="ink"
          className="ml-auto phone:order-last phone:ml-0 phone:min-h-10 phone:w-full"
          disabled={!isReady || isChecking}
          onClick={() => {
            if (!isReady) return;
            downloadFile(made.file, fileName);
            showToast(t("export.downloaded", { file: fileName }));
            onClose();
          }}
        >
          <Download aria-hidden size={16} />
          {t("export.download")}
        </Button>
        <Dialog.Close className="phone:ml-auto grid size-8 place-items-center rounded-control text-mute hover:bg-hover hover:text-ink phone:size-10">
          <X aria-hidden size={18} />
          <span className="sr-only">{t("export.close")}</span>
        </Dialog.Close>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1 border-b border-line px-[18px] pb-2.5 text-meta text-mute phone:px-4">
        <p>
          {t("export.fileName")}{" "}
          <code className="rounded-hair border border-line bg-ground px-1.5 py-0.5 font-mono font-semibold [overflow-wrap:anywhere] text-ink">
            {fileName}
          </code>
        </p>
        <p role="status" className="empty:hidden">
          {isReady && made.pages !== null && t("export.pages", { count: made.pages })}
        </p>
        <p>{t("export.exact")}</p>
      </div>
      <div
        role="region"
        aria-label={t("export.preview")}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto bg-ground px-[18px] pt-[18px] pb-[calc(4px+env(safe-area-inset-bottom))] phone:px-3 phone:pt-3"
      >
        {isChecking && (
          <div
            role="group"
            aria-labelledby="export-check"
            className="mb-3.5 rounded-sheet border border-dashed border-mute bg-sheet px-3.5 py-3"
          >
            <p id="export-check" className="flex items-center gap-1.5 font-bold">
              <CircleAlert aria-hidden size={16} className="flex-none" />
              {t("export.check", { count: checks.length })}
            </p>
            <ul className="mt-1.5 mb-1 list-disc pl-5">
              {checks.map((check, index) => (
                <li key={index}>{check}</li>
              ))}
            </ul>
            <p className="text-meta text-mute">{t("export.once")}</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {/* A phone has no field to go to. */}
              <Button className="handheld:hidden" onClick={onFix}>
                {t("export.fix")}
              </Button>
              <Button
                onClick={() => {
                  rememberAsked(id);
                  setIsAsked(true);
                }}
              >
                {t("export.anyway")}
              </Button>
            </div>
          </div>
        )}
        {made === null && (
          <div role="status" className="flex flex-col items-center gap-2 px-5 py-15 text-center">
            <span
              aria-hidden
              className="size-[26px] animate-spin rounded-full border-3 border-line border-t-ink motion-reduce:animate-none"
            />
            <p className="font-bold">{t("export.preparing")}</p>
            <p className="text-meta text-mute">{t("export.preparingHelp")}</p>
          </div>
        )}
        {made === "failed" && (
          <div role="alert" className="flex flex-col items-center gap-3 px-5 py-15 text-center">
            <p className="font-semibold">{t("export.failed")}</p>
            <Button
              onClick={() => {
                setMade(null);
                setAttempt((count) => count + 1);
              }}
            >
              {t("export.retry")}
            </Button>
          </div>
        )}
        {isReady && made.pages === null && (
          <p role="status" className="px-5 py-15 text-center">
            {t("export.noPreview")}
          </p>
        )}
        <div ref={box} />
      </div>
    </>
  );
}

function loadPdfCode() {
  // The Worker never makes a PDF, so its bundle goes without this code.
  if (typeof window === "undefined") return Promise.reject(new Error("Only in a browser"));
  return Promise.all([import("../pdf/make-pdf"), import("../pdf/show-pages")]);
}

/** Kept in this browser only: on another device, asking again does no harm (ADR 0026). */
const keyOf = (id: string) => `jobdash:export-asked:${id}`;
function wasAsked(id: string) {
  try {
    return localStorage.getItem(keyOf(id)) !== null;
  } catch {
    return false; // storage is off
  }
}
function rememberAsked(id: string) {
  try {
    localStorage.setItem(keyOf(id), "1");
  } catch {
    // Then it asks again next time.
  }
}
