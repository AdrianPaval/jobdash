"use client";

import type { UndoRemove } from "@jobdash/core";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { createContext, useContext, useRef, useState, type ReactNode, type RefObject } from "react";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import { useToast } from "@/ui/toast";
import { removeJob, saveJob } from "../actions";

/** The button that was pressed. */
type Opener = RefObject<HTMLElement | null>;
type Limits = { cap: number; isDemo: boolean };
const LimitsContext = createContext<Limits>({ cap: 0, isDemo: false });
const AskContext = createContext<(returnTo: Opener) => Promise<boolean>>(() =>
  Promise.resolve(false),
);

/**
 * Around the buttons that save and remove jobs. It knows how many the user may keep, for what to say at
 * the cap, and asks before a job goes that has notes or a next step.
 */
export function SavingLimits({ cap, isDemo, children }: Limits & { children: ReactNode }) {
  const t = useTranslations("applyNext");
  const [answer, setAnswer] = useState<((isSure: boolean) => void) | null>(null);
  const opener = useRef<HTMLElement>(null);
  const ask = (returnTo: Opener) =>
    new Promise<boolean>((resolve) => {
      opener.current = returnTo.current;
      setAnswer(() => resolve);
    });
  const close = (isSure: boolean) => {
    answer?.(isSure);
    setAnswer(null);
  };
  return (
    <LimitsContext value={{ cap, isDemo }}>
      <AskContext value={ask}>
        {children}
        <ConfirmDialog
          title={t("notesTitle")}
          text={t("notesText")}
          cancel={t("cancel")}
          confirm={t("externalConfirm")}
          isOpen={answer !== null}
          onOpenChange={() => {
            close(false);
          }}
          returnTo={opener}
          onConfirm={() => {
            close(true);
          }}
        />
      </AskContext>
    </LimitsContext>
  );
}

/** What to say when they can keep no more. */
export function useCapText() {
  const t = useTranslations("applyNext");
  const { cap, isDemo } = useContext(LimitsContext);
  return t(isDemo ? "capDemo" : "cap", { cap });
}

/** Saves and removes jobs, says so, and reads the page again. Both give null when it didn't work. */
export function useSaving() {
  const t = useTranslations();
  const router = useRouter();
  const showToast = useToast();
  const capText = useCapText();
  const ask = useContext(AskContext);

  const save = async (job: UndoRemove) => {
    const result = await saveJob(job).catch(() => null);
    router.refresh();
    if (result?.ok) return result.value.id;
    const message = result?.message ?? "errors.unexpected";
    showToast(message === "errors.cap_reached" ? capText : t(message));
    return null;
  };

  /**
   * `onUndone` gets the job's new id, to put the focus back: it was in the message. One with notes asks
   * first, unless `isAsked`, and Cancel gives the focus to `opener`. The server knows, so a page from before they were written asks too.
   */
  const remove = async (
    id: string,
    onUndone: (id: string) => void,
    { opener, isAsked = false }: { opener: Opener; isAsked?: boolean },
  ) => {
    let result = await removeJob({ id, isAsked }).catch(() => null);
    if (result && !result.ok && result.message === "errors.has_notes") {
      if (!(await ask(opener))) return null;
      result = await removeJob({ id, isAsked: true }).catch(() => null);
    }
    router.refresh();
    if (!result?.ok) {
      showToast(t(result?.message ?? "errors.unexpected"));
      return null;
    }
    const undo = result.value;
    showToast(
      t("applyNext.removed"),
      undo
        ? {
            label: t("applyNext.undo"),
            run: () => {
              void save(undo).then((newId) => {
                if (newId === null) return;
                showToast(t("applyNext.undone"));
                onUndone(newId);
              });
            },
          }
        : undefined,
    );
    return true;
  };
  return { save, remove };
}
