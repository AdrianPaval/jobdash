"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type Cap = {
  /** Only there when no more CVs fit. */
  text: string | undefined;
  /** How often New CV or Duplicate was pressed in vain. */
  presses: number;
  show: () => void;
};
const CapContext = createContext<Cap>({ text: undefined, presses: 0, show: () => undefined });

type Props = {
  text: string | undefined;
  /** The address asks for a new CV already. */
  isAsked?: boolean;
  children: ReactNode;
};

/** For a page where CVs are made: whether another one fits, and the line that says when none does. */
export function CapProvider({ text, isAsked = false, children }: Props) {
  const [presses, setPresses] = useState(0);
  const show = () => {
    setPresses((now) => now + 1);
  };
  return (
    <CapContext value={{ text, presses: presses + Number(isAsked), show }}>{children}</CapContext>
  );
}

export const useCap = () => useContext(CapContext);

/** Under the page's header, and empty until it has something to say. */
export function CapLine() {
  const { text, presses } = useCap();
  const line = useRef<HTMLParagraphElement>(null);
  // The button may be far down the list.
  useEffect(() => {
    if (presses > 0) line.current?.scrollIntoView({ block: "nearest" });
  }, [presses]);
  return (
    <p
      ref={line}
      role="status"
      className="mb-3 max-w-[720px] rounded-sheet border border-line bg-sheet px-3.5 py-2 empty:hidden"
    >
      {presses > 0 && text}
    </p>
  );
}
