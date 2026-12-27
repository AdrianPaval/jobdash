import type { ComponentProps } from "react";

/** A labelled text field. */
export function Field({ label, ...input }: ComponentProps<"input"> & { label: string }) {
  return (
    <label className="block font-semibold">
      {label}
      <input
        className="mt-1 block w-full rounded-control border border-mute bg-sheet px-3 py-[9px] font-normal text-ink focus-visible:border-focus focus-visible:outline-1 focus-visible:outline-offset-0"
        {...input}
      />
    </label>
  );
}
