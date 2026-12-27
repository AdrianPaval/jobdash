"use client";

import * as Radix from "@radix-ui/react-toggle-group";
import { createContext, useContext, type ReactNode } from "react";

// Styled by `aria-checked`: a tooltip around an item replaces its `data-state`.
const TONES = {
  rail: {
    group: "border-rail-line",
    item: "text-rail-text aria-checked:bg-on-rail aria-checked:text-rail",
  },
  sheet: {
    group: "border-line bg-sheet",
    item: "text-ink aria-checked:bg-selected",
  },
};
const Tone = createContext<keyof typeof TONES>("sheet");

type GroupProps<Value extends string> = {
  /** The group's name for screen readers. */
  label: string;
  value: Value;
  /** Gets the `value` of one of the items. */
  onValueChange: (value: Value) => void;
  tone?: keyof typeof TONES;
  className?: string;
  children: ReactNode;
};

/** A segmented control: always exactly one choice. One tab stop; the arrows move inside it. */
export function ToggleGroup<Value extends string>({
  label,
  value,
  onValueChange,
  tone = "sheet",
  className = "",
  children,
}: GroupProps<Value>) {
  return (
    <Tone value={tone}>
      <Radix.Root
        type="single"
        aria-label={label}
        value={value}
        onValueChange={(next) => {
          if (next) onValueChange(next as Value); // empty: the current choice was pressed again
        }}
        className={`inline-flex w-fit rounded-control border ${TONES[tone].group} ${className}`}
      >
        {children}
      </Radix.Root>
    </Tone>
  );
}

export function ToggleGroupItem({ className = "", ...props }: Radix.ToggleGroupItemProps) {
  const tone = useContext(Tone);
  return (
    <Radix.Item
      className={`inline-flex min-h-7 items-center justify-center gap-[7px] rounded-[5px] px-3 py-1 font-semibold ${TONES[tone].item} ${className}`}
      {...props}
    />
  );
}
