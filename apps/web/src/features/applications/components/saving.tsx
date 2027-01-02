"use client";

import type { UndoRemove } from "@jobdash/core";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { createContext, useContext, type ReactNode } from "react";
import { useToast } from "@/ui/toast";
import { removeJob, saveJob } from "../actions";

type Limits = { cap: number; isDemo: boolean };
const LimitsContext = createContext<Limits>({ cap: 0, isDemo: false });

/** How many jobs the user may keep, for what to say at the cap. */
export function SavingLimits({ cap, isDemo, children }: Limits & { children: ReactNode }) {
  return <LimitsContext value={{ cap, isDemo }}>{children}</LimitsContext>;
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

  const save = async (job: UndoRemove) => {
    const result = await saveJob(job).catch(() => null);
    router.refresh();
    if (result?.ok) return result.value.id;
    const message = result?.message ?? "errors.unexpected";
    showToast(message === "errors.cap_reached" ? capText : t(message));
    return null;
  };

  /** `onUndone` gets the job's new id, to put the focus back: it was in the message. */
  const remove = async (id: string, onUndone: (id: string) => void) => {
    const result = await removeJob({ id }).catch(() => null);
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
