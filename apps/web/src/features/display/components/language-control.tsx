"use client";

import { useLocale, useTranslations } from "next-intl";
import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";
import { LOCALES } from "../options";
import { useDisplaySetting } from "./use-display-setting";

const NAMES = { en: "English", it: "Italiano" };

/** EN or IT, on an ink surface. */
export function LanguageControl({ className }: { className?: string }) {
  const t = useTranslations("shell");
  const [locale, choose] = useDisplaySetting("locale", useLocale());
  return (
    <ToggleGroup
      label={t("language")}
      tone="rail"
      value={locale}
      onValueChange={choose}
      {...(className && { className })}
    >
      {LOCALES.map((option) => (
        <ToggleGroupItem key={option} value={option}>
          {option.toUpperCase()}
          <span lang={option} className="sr-only">
            {NAMES[option]}
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
