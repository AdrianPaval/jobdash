"use client";

import type { ListView } from "@jobdash/core";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useOptimistic, useTransition } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";

/** Active or Finished, each with how many there are. The address says which, so Back returns to it. */
export function ViewSwitch({ view, counts }: { view: ListView; counts: Record<ListView, number> }) {
  const t = useTranslations("applications");
  const router = useRouter();
  const [isBusy, start] = useTransition();
  const [shown, setShown] = useOptimistic(view);
  return (
    <div aria-busy={isBusy}>
      <ToggleGroup
        label={t("views")}
        value={shown}
        onValueChange={(next) => {
          start(() => {
            setShown(next);
            router.replace(next === "finished" ? "/applications?view=finished" : "/applications", {
              scroll: false,
            });
          });
        }}
      >
        {(["active", "finished"] as const).map((one) => (
          <ToggleGroupItem key={one} value={one} className="phone:min-h-10">
            {t(one)} <span className={one === shown ? "" : "text-mute"}>{counts[one]}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
