"use client";

import { useRef, useState, type ReactNode } from "react";
import { Button } from "./button";

type Props = {
  /** The button that opens it. */
  label: string;
  cancel: string;
  children: (close: () => void) => ReactNode;
};

/** A form behind a button. It opens in place, with the focus on its first field, and Cancel closes it. */
export function Expandable({ label, cancel, children }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  if (!isOpen)
    return (
      <Button
        ref={opener}
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {label}
      </Button>
    );
  const close = () => {
    setIsOpen(false);
  };
  return (
    <div
      role="group"
      aria-label={label}
      ref={focusFirstField}
      className="max-w-[420px] rounded-control border border-line p-3.5"
    >
      {children(close)}
      <Button
        size="small"
        className="mt-4"
        onClick={() => {
          close();
          // Its button is back only after this render.
          requestAnimationFrame(() => opener.current?.focus());
        }}
      >
        {cancel}
      </Button>
    </div>
  );
}

const focusFirstField = (group: HTMLElement | null) => group?.querySelector("input")?.focus();
