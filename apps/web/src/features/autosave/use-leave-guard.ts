"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import type { createSaver } from "./saver";

type Saver = Pick<
  ReturnType<typeof createSaver<unknown, unknown>>,
  "flush" | "hasSaved" | "hasUnsaved"
>;

/**
 * Keeps the user from leaving the page before everything on it is saved. `saver` has to stay the same.
 * `leaveQuestion` is asked before leaving with changes that can't be saved.
 */
export function useLeaveGuard(saver: Saver, leaveQuestion: string) {
  const router = useRouter();

  /** A link inside the app waits for the save: the next page may show what changed. */
  const onClick = useEffectEvent((event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest("a") : null;
    if (!link || !saver.hasUnsaved() || !opensHere(event, link)) return;
    event.preventDefault();
    const { pathname, search, hash } = new URL(link.href);
    void saver.flush().then((isSaved) => {
      if (isSaved || window.confirm(leaveQuestion)) router.push(pathname + search + hash);
    });
  });

  useEffect(() => {
    const onLinkClick = (event: MouseEvent) => onClick(event);
    const onUnload = (event: BeforeUnloadEvent) => {
      if (saver.hasUnsaved()) event.preventDefault();
    };
    // A phone may close a page in the background without a word.
    const onHide = () => {
      if (document.visibilityState === "hidden" && saver.hasUnsaved()) void saver.flush();
    };
    document.addEventListener("click", onLinkClick, { capture: true });
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("click", onLinkClick, { capture: true });
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("visibilitychange", onHide);
      // The Back button shows a page as it was.
      void saver.flush().then(() => {
        if (saver.hasSaved()) router.refresh();
      });
    };
  }, [saver, router]);
}

/** Whether a click on a link replaces this page with another one of ours. */
const opensHere = (event: MouseEvent, link: HTMLAnchorElement) =>
  event.button === 0 &&
  !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) &&
  !link.target &&
  !link.getAttribute("href")?.startsWith("#") &&
  link.origin === window.location.origin;
