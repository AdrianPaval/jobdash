"use client";

import { X } from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const VISIBLE_MS = 8000;

const ToastContext = createContext<(text: string) => void>(() => undefined);

/** Says that something is done, for example `showToast("Deleted.")`. */
export const useToast = () => useContext(ToastContext);

/** Shows one short message at a time. It sits outside the page, so it survives going to another one. */
export function ToastProvider({ dismiss, children }: { dismiss: string; children: ReactNode }) {
  const [toast, setToast] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast(null);
    }, VISIBLE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [toast]);
  return (
    <ToastContext
      value={(text) => {
        setToast({ text });
      }}
    >
      {children}
      {/* Always there: a screen reader only reads out what changes inside it. */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-3.5 bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 flex justify-center md:bottom-5"
      >
        {toast && (
          <p className="pointer-events-auto flex max-w-[460px] items-center gap-2 rounded-sheet border border-line bg-sheet py-2 pr-2 pl-3.5 text-ink">
            <span className="min-w-0 [overflow-wrap:anywhere]">{toast.text}</span>
            <button
              type="button"
              onClick={() => {
                setToast(null);
              }}
              className="grid size-8 flex-none place-items-center rounded-control text-mute hover:bg-hover hover:text-ink"
            >
              <X aria-hidden size={16} />
              <span className="sr-only">{dismiss}</span>
            </button>
          </p>
        )}
      </div>
    </ToastContext>
  );
}
