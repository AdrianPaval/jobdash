import { Check } from "lucide-react";
import type { ComponentProps } from "react";

/** A labelled checkbox: the browser's own control, drawn as DESIGN.md's box. */
export function Checkbox({
  label,
  ...input
}: Omit<ComponentProps<"input">, "type"> & { label: string }) {
  return (
    <label className="flex min-h-6 items-start gap-2 font-semibold">
      <span className="relative mt-0.5 grid size-[18px] flex-none place-items-center">
        <input
          type="checkbox"
          className="peer absolute inset-0 appearance-none rounded-tag border-[1.6px] border-mute bg-sheet checked:border-button-ink checked:bg-button-ink"
          {...input}
        />
        <Check
          aria-hidden
          size={13}
          strokeWidth={3}
          className="pointer-events-none relative text-on-button-ink opacity-0 peer-checked:opacity-100"
        />
      </span>
      {label}
    </label>
  );
}
