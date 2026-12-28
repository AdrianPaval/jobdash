"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { useToast } from "@/ui/toast";
import { makeCvActive } from "../actions";
import type { Place } from "./places";

const LOOK: Record<Place, string> = {
  rail: "mt-1 w-full border-rail-line bg-rail-raised py-1.5 text-on-rail",
  bar: "w-full min-h-10 border-rail-line bg-rail-raised text-on-rail",
  header: "max-w-[260px] border-mute bg-sheet py-1 text-ink",
};

type Props = {
  place: Place;
  /** Empty when none is. */
  active: string;
  options: { id: string; name: string; done: string }[];
  texts: { label: string; choose: string; failed: string };
};

export function ActiveCvSelect({ place, active, options, texts }: Props) {
  const router = useRouter();
  const showToast = useToast();
  const [, start] = useTransition();
  const [shown, show] = useOptimistic(active);
  return (
    <select
      aria-label={texts.label}
      value={shown}
      onChange={({ target }) => {
        const chosen = options.find(({ id }) => id === target.value);
        if (!chosen) return;
        start(async () => {
          show(chosen.id);
          const result = await makeCvActive({ id: chosen.id }).catch(() => null);
          showToast(result?.ok ? chosen.done : texts.failed);
          router.refresh();
        });
      }}
      className={`min-w-0 rounded-control border px-2 text-ellipsis ${LOOK[place]}`}
    >
      {!shown && (
        <option value="" className="bg-sheet text-ink">
          {texts.choose}
        </option>
      )}
      {options.map(({ id, name }) => (
        <option key={id} value={id} className="bg-sheet text-ink">
          {name}
        </option>
      ))}
    </select>
  );
}
