"use client";

import { Slot, type SlotProps } from "@radix-ui/react-slot";
import * as Radix from "@radix-ui/react-tooltip";
import type { ReactElement } from "react";

/**
 * Passes on what Radix adds, except the description: it is the element's name again, so a screen
 * reader would read it twice.
 */
function Undescribed({ "aria-describedby": description, ...added }: SlotProps) {
  void description;
  return <Slot {...added} />;
}

type Props = {
  text: string;
  side?: "right" | "top";
  /** Hides the tooltip, for example at widths where the name itself is visible. */
  className?: string;
  /** One element, with `text` in its accessible name. */
  children: ReactElement;
};

/** Shows an icon's name on hover and on keyboard focus. Escape closes it. */
export function Tooltip({ text, side = "right", className = "", children }: Props) {
  return (
    <Radix.Provider delayDuration={300}>
      <Radix.Root>
        <Radix.Trigger asChild>
          <Undescribed>{children}</Undescribed>
        </Radix.Trigger>
        <Radix.Portal>
          <Radix.Content
            side={side}
            sideOffset={8}
            className={`z-20 rounded-chip border border-line bg-sheet px-2 py-1 text-label font-semibold text-ink ${className}`}
          >
            {text}
          </Radix.Content>
        </Radix.Portal>
      </Radix.Root>
    </Radix.Provider>
  );
}
