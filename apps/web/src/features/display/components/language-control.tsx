"use client";

import { useLocale, useTranslations } from "next-intl";
import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";
import { LOCALES } from "../options";
import { useDisplaySetting } from "./use-display-setting";

const NAMES = { en: "English", it: "Italiano" };

/** EN or IT: on a page, or on the ink bar that a visitor sees. */
export function LanguageControl({ place }: { place: "bar" | "page" }) {
  const t = useTranslations("shell");
  const [locale, choose] = useDisplaySetting("locale", useLocale());
  return (
    <ToggleGroup
      label={t("language")}
      tone={place === "bar" ? "rail" : "sheet"}
      value={locale}
      onValueChange={choose}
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
