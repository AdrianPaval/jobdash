"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";
import { THEMES, type Theme } from "../options";
import { useDisplaySetting } from "./use-display-setting";

const ICONS = { system: Monitor, light: Sun, dark: Moon };

export function ThemeControl({ theme }: { theme: Theme }) {
  const t = useTranslations("shell");
  const [value, choose] = useDisplaySetting("theme", theme);
  return (
    <ToggleGroup label={t("theme")} value={value} onValueChange={choose}>
      {THEMES.map((option) => {
        const Icon = ICONS[option];
        return (
          <ToggleGroupItem key={option} value={option}>
            {/* The narrowest phones have room for the names alone. */}
            <Icon aria-hidden size={16} className="max-[359px]:hidden" />
            {t(option)}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
