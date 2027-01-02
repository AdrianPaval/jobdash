"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SaveStatus } from "@/features/autosave/saver";
import { useLeaveGuard } from "@/features/autosave/use-leave-guard";
import { createAutosave } from "../autosave";

type Options = {
  id: string;
  save: Parameters<typeof createAutosave>[0]["save"];
  /** Asked before leaving with changes that can't be saved. */
  leaveQuestion: string;
  /** Has to stay the same function. */
  onNewHeadline: (headline: string | null) => void;
  /** Has to stay the same function. */
  onNewRole: () => void;
  /** Has to stay the same function. */
  onTranslating: () => void;
};

/** Saves a CV while it is edited, and keeps the user from leaving before that is done. */
export function useAutosave(options: Options) {
  const { id, save, leaveQuestion, onNewHeadline, onNewRole, onTranslating } = options;
  const router = useRouter();
  const [status, setStatus] = useState<SaveStatus>({ is: "idle" });
  const [autosave] = useState(() =>
    createAutosave({
      id,
      save,
      onStatus: setStatus,
      // The header and the shell show these.
      onSaved: ({ name, language, targetRoleId }, { newHeadline, needsTranslation }) => {
        if (newHeadline !== undefined) onNewHeadline(newHeadline);
        if (targetRoleId !== undefined) onNewRole();
        if (needsTranslation === false) onTranslating();
        if (name !== undefined || language !== undefined) router.refresh();
      },
    }),
  );

  useLeaveGuard(autosave, leaveQuestion);

  /** Before something outside the form, such as signing out. */
  const saveNow = () => {
    if (autosave.hasUnsaved()) void autosave.flush();
  };
  return { status, edit: autosave.edit, hold: autosave.hold, flush: autosave.flush, saveNow };
}
