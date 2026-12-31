"use client";

import { X } from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const VISIBLE_MS = 8000;

/** Such as Undo. Pressing it closes the message. */
type ToastAction = { label: string; run: () => void };
type Toast = { id: number; text: string; action: ToastAction | undefined };

const ToastContext = createContext<(text: string, action?: ToastAction) => void>(() => undefined);

/** Says that something is done, for example `showToast("Deleted.")`. */
export const useToast = () => useContext(ToastContext);

type Region = {
  toast: Toast | null;
  dismiss: string;
  close: () => void;
  setIsHeld: (isHeld: boolean) => void;
  setHasOutlet: (hasOutlet: boolean) => void;
};
const RegionContext = createContext<Region | null>(null);

/** Shows one short message at a time. It sits outside the page, so it survives going to another one. */
export function ToastProvider({ dismiss, children }: { dismiss: string; children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  /** It stays while someone points at it or has the focus in it: they may be about to press Undo. */
  const [isHeld, setIsHeld] = useState(false);
  const [hasOutlet, setHasOutlet] = useState(false);
  useEffect(() => {
    if (!toast || isHeld) return;
    const timer = setTimeout(() => {
      setToast(null);
    }, VISIBLE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [toast, isHeld]);
  const close = () => {
    setToast(null);
    setIsHeld(false);
  };
  return (
    <ToastContext
      value={(text, action) => {
        setToast((last) => ({ id: (last?.id ?? 0) + 1, text, action }));
      }}
    >
      <RegionContext value={{ toast, dismiss, close, setIsHeld, setHasOutlet }}>
        {children}
        {!hasOutlet && <ToastRegion />}
      </RegionContext>
    </ToastContext>
  );
}

/** Shows the messages inside a modal dialog while it is open: nothing outside it can be reached. */
export function ToastOutlet() {
  const region = useContext(RegionContext);
  const setHasOutlet = region?.setHasOutlet;
  const setIsHeld = region?.setIsHeld;
  useEffect(() => {
    setHasOutlet?.(true);
    return () => {
      setHasOutlet?.(false);
      setIsHeld?.(false);
    };
  }, [setHasOutlet, setIsHeld]);
  return <ToastRegion />;
}

function ToastRegion() {
  const region = useContext(RegionContext);
  if (!region) return null;
  const { toast, dismiss, close, setIsHeld } = region;
  const hold = () => {
    setIsHeld(true);
  };
  // Always there: a screen reader only reads out what changes inside it.
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-3.5 bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 flex justify-center md:bottom-5"
    >
      {toast && (
        <div
          onPointerEnter={hold}
          onPointerLeave={({ currentTarget }) => {
            setIsHeld(currentTarget.contains(document.activeElement));
          }}
          onFocus={hold}
          onBlur={() => {
            setIsHeld(false);
          }}
          className="pointer-events-auto flex max-w-[460px] items-center gap-2 rounded-sheet border border-line bg-sheet py-2 pr-2 pl-3.5 text-ink"
        >
          {/* A new one each time, or the same words twice would be read out once. */}
          <p key={toast.id} className="min-w-0 [overflow-wrap:anywhere]">
            {toast.text}
          </p>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                close();
                toast.action?.run();
              }}
              className="min-h-8 flex-none rounded-control px-2 font-bold underline underline-offset-2 hover:bg-hover"
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            onClick={close}
            className="grid size-8 flex-none place-items-center rounded-control text-mute hover:bg-hover hover:text-ink"
          >
            <X aria-hidden size={16} />
            <span className="sr-only">{dismiss}</span>
          </button>
        </div>
      )}
    </div>
  );
}
