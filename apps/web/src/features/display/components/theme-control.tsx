"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";
import { Tooltip } from "@/ui/tooltip";
import { THEMES, type Theme } from "../options";
import { useDisplaySetting } from "./use-display-setting";

const ICONS = { system: Monitor, light: Sun, dark: Moon };

/** Below the `xl` breakpoint, where the `max-xl:` classes stack the rail. */
const ICON_RAIL = "(width < 80rem)";

/** On the icon rail the choices are stacked, so a tooltip above one would cover the next. */
const useIsStacked = () =>
  useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(ICON_RAIL);
      query.addEventListener("change", onChange);
      return () => {
        query.removeEventListener("change", onChange);
      };
    },
    () => window.matchMedia(ICON_RAIL).matches,
    () => false,
  );

type Props = {
  theme: Theme;
  /** On the rail only the icons fit, so their names are in tooltips. */
  place: "rail" | "page";
  className?: string;
};

export function ThemeControl({ theme, place, className }: Props) {
  const t = useTranslations("shell");
  const [value, choose] = useDisplaySetting("theme", theme);
  const isStacked = useIsStacked();
  const onRail = place === "rail";
  return (
    <ToggleGroup
      label={t("theme")}
      tone={onRail ? "rail" : "sheet"}
      value={value}
      onValueChange={choose}
      {...(className && { className })}
    >
      {THEMES.map((option) => {
        const Icon = ICONS[option];
        const item = (
          <ToggleGroupItem key={option} value={option}>
            <Icon aria-hidden size={16} />
            <span className={onRail ? "sr-only" : ""}>{t(option)}</span>
          </ToggleGroupItem>
        );
        if (!onRail) return item;
        return (
          <Tooltip key={option} text={t(option)} side={isStacked ? "right" : "top"}>
            {item}
          </Tooltip>
        );
      })}
    </ToggleGroup>
  );
}
