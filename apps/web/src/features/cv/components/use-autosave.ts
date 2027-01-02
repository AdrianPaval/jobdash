"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { createAutosave, type SaveStatus } from "../autosave";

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

  /** A link inside the app waits for the save: the next page may show matches. */
  const onClick = useEffectEvent((event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest("a") : null;
    if (!link || !autosave.hasUnsaved() || !opensHere(event, link)) return;
    event.preventDefault();
    const { pathname, search, hash } = new URL(link.href);
    void autosave.flush().then((isSaved) => {
      if (isSaved || window.confirm(leaveQuestion)) router.push(pathname + search + hash);
    });
  });

  useEffect(() => {
    const onLinkClick = (event: MouseEvent) => onClick(event);
    const onUnload = (event: BeforeUnloadEvent) => {
      if (autosave.hasUnsaved()) event.preventDefault();
    };
    // A phone may close a page in the background without a word.
    const onHide = () => {
      if (document.visibilityState === "hidden" && autosave.hasUnsaved()) void autosave.flush();
    };
    document.addEventListener("click", onLinkClick, { capture: true });
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("click", onLinkClick, { capture: true });
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("visibilitychange", onHide);
      // The Back button shows a page as it was, with the matches of the CV before these edits.
      void autosave.flush().then(() => {
        if (autosave.hasSaved()) router.refresh();
      });
    };
  }, [autosave, router]);

  /** Before something outside the form, such as signing out. */
  const saveNow = () => {
    if (autosave.hasUnsaved()) void autosave.flush();
  };
  return { status, edit: autosave.edit, hold: autosave.hold, flush: autosave.flush, saveNow };
}

/** Whether a click on a link replaces this page with another one of ours. */
const opensHere = (event: MouseEvent, link: HTMLAnchorElement) =>
  event.button === 0 &&
  !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) &&
  !link.target &&
  !link.getAttribute("href")?.startsWith("#") &&
  link.origin === window.location.origin;
