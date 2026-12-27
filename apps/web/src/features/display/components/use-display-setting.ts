"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import type { DisplaySettings } from "../options";

/**
 * A choice that is saved in a cookie. It shows at once; the page then renders again with it, and
 * keeps what was typed. If saving fails, the control goes back to the current value.
 */
export function useDisplaySetting<Name extends keyof DisplaySettings>(
  name: Name,
  current: DisplaySettings[Name],
) {
  const router = useRouter();
  const [value, show] = useOptimistic(current);
  const [, startTransition] = useTransition();
  const choose = (next: DisplaySettings[Name]) => {
    startTransition(async () => {
      show(next);
      const saved = await fetch("/api/display", {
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
