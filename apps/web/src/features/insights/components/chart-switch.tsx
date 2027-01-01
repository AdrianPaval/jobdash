"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";

type Props = {
  title: string;
  /** What stands beside the switch. */
  heading: ReactNode;
  chart: ReactNode;
  table: ReactNode;
};

/** The same numbers as a chart or as a table. Each panel has a choice of its own. */
export function ChartSwitch({ title, heading, chart, table }: Props) {
  const t = useTranslations("insights");
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <>
      <div className="mb-3 flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-[1_1_260px]">{heading}</div>
        <ToggleGroup label={`${t("view")}: ${title}`} value={view} onValueChange={setView}>
          <ToggleGroupItem value="chart">{t("chart")}</ToggleGroupItem>
          <ToggleGroupItem value="table">{t("table")}</ToggleGroupItem>
        </ToggleGroup>
      </div>
      {view === "chart" ? chart : table}
    </>
  );
}
