"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { SlidersHorizontal, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/ui/button";
import { ToastOutlet } from "@/ui/toast";

/** The same as the "tablet" variant in globals.css. */
const TABLET = "(48rem <= width < 64rem) and ((height >= 30rem) or (not (pointer: coarse)))";

/** Whether the details open over the page. Elsewhere they are beside it, or on a phone under it. */
const useIsTablet = () =>
  useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(TABLET);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(TABLET).matches,
    () => false, // CSS hides them on a tablet until the browser takes over
  );

/** A phone's page has a link to them: they come after the whole CV. */
export const CV_DETAILS = "cv-details";

/** What isn't written on the page: settings, market fit and skills. */
export function CvDetails({ children }: { children: ReactNode }) {
  const t = useTranslations("cvs");
  if (useIsTablet()) return null;
  return (
    <aside
      id={CV_DETAILS}
      tabIndex={-1}
      aria-label={t("details")}
      className="flex scroll-mt-4 flex-col gap-6 outline-none tablet:hidden lg:sticky lg:top-0 lg:-mt-[22px] lg:-mb-20 lg:h-dvh lg:overflow-y-auto lg:border-l lg:border-line lg:bg-sheet lg:p-[26px] lg:shadow-plane handheld:mt-3.5 handheld:gap-3.5 handheld:*:rounded-sheet handheld:*:border handheld:*:border-line handheld:*:bg-sheet handheld:*:p-4"
    >
      {children}
    </aside>
  );
}

type SheetProps = {
  isOpen: boolean;
  /** Has to stay the same function. */
  onOpenChange: (isOpen: boolean) => void;
  children: ReactNode;
};

/** On a tablet, the button that opens the same details as a sheet over the page. */
export function CvDetailsSheet({ isOpen, onOpenChange, children }: SheetProps) {
  const t = useTranslations("cvs");
  const isTablet = useIsTablet();
  useEffect(() => {
    // Not when a wide window gets narrower later on.
    if (!window.matchMedia(TABLET).matches) onOpenChange(false);
  }, [isTablet, onOpenChange]);
  if (!isTablet) return null;
  return (
    <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>
        <Button size="small">
          <SlidersHorizontal aria-hidden size={16} />
          {t("details")}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-scrim" />
        <Dialog.Content
          aria-describedby={undefined}
          className="sheet-slide fixed inset-y-0 right-0 z-20 flex w-[min(440px,92vw)] flex-col gap-6 overflow-y-auto bg-sheet px-[26px] pt-3.5 pb-6 shadow-plane outline-none"
        >
          <div className="flex items-center justify-between gap-4">
            <Dialog.Title className="font-display text-title font-bold">
              {t("details")}
            </Dialog.Title>
            <Dialog.Close className="-mr-1.5 grid size-8 place-items-center rounded-control text-mute hover:bg-hover hover:text-ink">
              <X aria-hidden size={18} />
              <span className="sr-only">{t("closeDetails")}</span>
            </Dialog.Close>
          </div>
          {children}
          <ToastOutlet />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
