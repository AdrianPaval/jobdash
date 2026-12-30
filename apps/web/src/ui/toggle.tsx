import { Check } from "lucide-react";
import type { ComponentProps } from "react";

/** A button that is on or off, with DESIGN.md's box. */
export function Toggle({
  isPressed,
  children,
  ...props
}: Omit<ComponentProps<"button">, "className"> & { isPressed: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={isPressed}
      className="group inline-flex items-center gap-2 rounded-control border border-line bg-sheet px-3 py-2 font-semibold whitespace-nowrap text-ink enabled:hover:bg-hover disabled:opacity-60 aria-pressed:border-button-ink"
      {...props}
    >
      <span
        aria-hidden
        className="grid size-4 flex-none place-items-center rounded-tag border-[1.5px] border-mute text-on-button-ink group-aria-pressed:border-button-ink group-aria-pressed:bg-button-ink"
      >
        {isPressed && <Check size={12} strokeWidth={3} />}
      </span>
      {children}
    </button>
  );
}
