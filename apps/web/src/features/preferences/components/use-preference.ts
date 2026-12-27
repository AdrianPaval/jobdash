"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import type { Preferences } from "../options";

/**
 * A choice that is saved in a cookie. It shows at once; the page then renders again with it, and
 * keeps what was typed. If saving fails, the control goes back to the current value.
 */
export function usePreference<Name extends keyof Preferences>(
  name: Name,
  current: Preferences[Name],
) {
  const router = useRouter();
  const [value, show] = useOptimistic(current);
  const [, startTransition] = useTransition();
  const choose = (next: Preferences[Name]) => {
    startTransition(async () => {
      show(next);
      const saved = await fetch("/api/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [name]: next }),
      }).catch(() => null);
      if (saved?.ok)
        startTransition(() => {
          router.refresh();
        });
    });
  };
  return [value, choose] as const;
}
