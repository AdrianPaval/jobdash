"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { ArrowLeft, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  startTransition,
  useEffect,
  useEffectEvent,
  useOptimistic,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { focusRow } from "./job-rows";

/** Tailwind's `lg`, from which the panel sits beside the list. */
const WIDE = "(width >= 64rem)";

const useIsWide = () =>
  useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE).matches,
    () => true, // CSS hides the panel on a narrow screen until the browser takes over
  );

type Props = {
  job: number | null;
  /** The same list with no job open. */
  closeHref: string;
  title: string;
  children: ReactNode;
};

/** The job being read: beside the list on a wide screen, or else a sheet over it. */
export function DetailPanel({ job, closeHref, title, children }: Props) {
  const t = useTranslations("jobs");
  const router = useRouter();
  const isWide = useIsWide();
  const [isOpen, showOpen] = useOptimistic(job !== null);
  const panel = useRef<HTMLElement>(null);

  const close = () => {
    startTransition(() => {
      showOpen(false);
      router.replace(closeHref, { scroll: false });
    });
  };

  // Opening a job moves the focus into it, to read on by keyboard. Loading a page with one doesn't.
  const lastJob = useRef(job);
  useEffect(() => {
    if (job !== null && job !== lastJob.current) {
      panel.current?.scrollTo(0, 0);
      panel.current?.focus();
    }
    lastJob.current = job;
  }, [job]);

  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || !isWide || !isOpen) return;
    if (event.target instanceof HTMLInputElement) return; // there it clears the query
    close();
    focusRow(job);
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onEscape(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);

  if (isWide)
    return (
      <aside
        ref={panel}
        aria-label={t("detail")}
        tabIndex={isOpen ? 0 : undefined}
        className="sticky top-0 -mt-[22px] -mb-20 h-dvh overflow-y-auto border-l border-line bg-sheet p-[26px] shadow-plane focus-visible:-outline-offset-2 max-lg:hidden"
      >
        {isOpen ? (
          <>
            <button
              type="button"
              onClick={() => {
                close();
                focusRow(job);
              }}
              className="float-right -mt-1.5 -mr-1.5 ml-2 grid size-8 place-items-center rounded-control text-mute hover:bg-hover hover:text-ink"
            >
              <X aria-hidden size={18} />
              <span className="sr-only">{t("close")}</span>
            </button>
            <h2 className={TITLE}>{title}</h2>
            {children}
          </>
        ) : (
          <p className="text-mute">{t("pickOne")}</p>
        )}
      </aside>
    );
  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-scrim" />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            focusRow(lastJob.current);
          }}
          className="sheet-slide fixed inset-y-0 right-0 z-20 w-full overflow-y-auto bg-sheet px-[max(16px,env(safe-area-inset-left))] pt-[max(12px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))] shadow-plane outline-none md:w-[min(440px,92vw)] md:px-[26px]"
        >
          <Dialog.Close className="mb-2 -ml-1.5 inline-flex min-h-9 items-center gap-1.5 rounded-control px-1.5 font-semibold text-ink hover:bg-hover">
            <ArrowLeft aria-hidden size={18} />
            {t("back")}
          </Dialog.Close>
          <Dialog.Title className={TITLE}>{title}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const TITLE = "font-display text-title font-bold break-words";
