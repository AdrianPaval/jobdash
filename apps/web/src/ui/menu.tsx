"use client";

import * as Radix from "@radix-ui/react-dropdown-menu";
import { Ellipsis } from "lucide-react";
import type { ComponentProps, ReactNode, Ref } from "react";

type Props = {
  /** What the button is for, since it only shows "…". */
  label: string;
  /** The button, for a dialog that an item opens: it gives the focus back. */
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
};

/** The actions that a row has no room for, behind a "…" button. */
export function Menu({ label, ref, children }: Props) {
  return (
    <Radix.Root modal={false}>
      <Radix.Trigger
        ref={ref}
        className="grid h-7 w-8 flex-none place-items-center rounded-chip border border-line bg-sheet text-ink hover:bg-hover phone:size-10"
      >
        <Ellipsis aria-hidden size={16} />
        <span className="sr-only">{label}</span>
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          align="end"
          sideOffset={4}
          collisionPadding={8}
          className="z-20 min-w-40 rounded-control border border-line bg-sheet p-1 text-ink"
        >
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

const ITEM =
  "flex w-full cursor-pointer items-center gap-2 rounded-chip px-2.5 py-1.5 font-semibold outline-none data-highlighted:bg-selected phone:py-2.5";

export const MenuItem = (props: ComponentProps<typeof Radix.Item>) => (
  <Radix.Item className={ITEM} {...props} />
);
