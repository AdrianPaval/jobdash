"use client";

import type { Scope } from "@jobdash/core";
import { useTranslations } from "next-intl";
import { Toggle } from "@/ui/toggle";
import { saveScope } from "../actions";

type Props = {
  scope: Scope;
  /** Shows the choice. It is remembered here, for this page and the others that have these toggles. */
  onChange: (filter: keyof Scope) => Scope;
};

/** Remote and Italy. Search and Market insights share them: a change on one is there on the other. */
export function ScopeToggles({ scope, onChange }: Props) {
  const t = useTranslations("jobs");
  const flip = (filter: keyof Scope) => {
    const next = onChange(filter);
    // The address already has the choice. If this fails, only the next visit starts without it.
    void saveScope(next).catch(() => undefined);
  };
  return (
    <div role="group" aria-label={t("scope")} className="flex gap-2.5">
      <Toggle
        isPressed={scope.remote}
        onClick={() => {
          flip("remote");
        }}
      >
        {t("remote")}
      </Toggle>
      <Toggle
        isPressed={scope.italy}
        onClick={() => {
          flip("italy");
        }}
      >
        {t("italy")}
      </Toggle>
    </div>
  );
}
