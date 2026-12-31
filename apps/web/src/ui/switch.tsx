import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<"button">, "className" | "children"> & {
  isOn: boolean;
  /** What it switches. */
  children: ReactNode;
  /** The words for the two states, shown beside the slider. */
  on: string;
  off: string;
};

/** A setting that is on or off and changes at once, with its state in words. */
export function Switch({ isOn, children, on, off, ...props }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      className="group inline-flex items-center gap-2.5 rounded-control px-1 py-1.5 whitespace-nowrap text-ink enabled:hover:bg-hover disabled:opacity-60"
      {...props}
    >
      {children}
      <span
        aria-hidden
        className="flex h-[22px] w-10 flex-none items-center rounded-pill border-[1.5px] border-mute bg-sheet px-[3px] group-aria-checked:border-button-ink group-aria-checked:bg-button-ink"
      >
        <span className="size-3.5 rounded-pill bg-mute transition-transform group-aria-checked:translate-x-[17px] group-aria-checked:bg-on-button-ink motion-reduce:transition-none" />
      </span>
      {/* Both words take their room, so that the slider doesn't move away from under the pointer. */}
      <span aria-hidden className="grid text-left font-bold">
        <span className={`col-start-1 row-start-1 ${isOn ? "" : "invisible"}`}>{on}</span>
        <span className={`col-start-1 row-start-1 ${isOn ? "invisible" : ""}`}>{off}</span>
      </span>
    </button>
  );
}
