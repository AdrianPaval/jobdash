"use client";

import type { MarketInsights, Scope } from "@jobdash/core";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { startTransition, useEffect, useOptimistic, useRef } from "react";
import { ScopeToggles } from "@/features/jobs/components/scope-toggles";
import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";
import { addressOf, FIRST_SPAN, SPANS, type Market } from "../address";

type Props = {
  /** What the page shows. */
  market: Market & { roleId: number };
  data: Pick<MarketInsights, "roles" | "allJobs" | "cv" | "trends">;
};

/** The role and the two toggles. They are in the address, and everything below follows them. */
export function InsightsToolbar({ market, data }: Props) {
  const t = useTranslations("insights");
  const locale = useLocale() === "it" ? "it" : "en";
  const router = useRouter();
  const [shown, show] = useOptimistic(market);
  // The last choice made, so that a second one on a slow line doesn't undo the first.
  const asked = useRef(market);
  useEffect(() => {
    asked.current = market;
  }, [market]);

  const go = ({ skillId = null, ...changes }: Partial<Market & { roleId: number }>) => {
    // Another role or scope has other skills, so the open one closes.
    const next = { ...asked.current, ...changes, skillId };
    asked.current = next;
    startTransition(() => {
      show(next);
      router.push(addressOf(next), { scroll: false });
    });
    return next;
  };
  const flip = (filter: keyof Scope): Scope => {
    const { remote, italy } = go({ [filter]: !asked.current[filter] });
    return { remote, italy };
  };

  const nameOf = (id: number, label: string, jobs: number) => {
    const name = t("option", { role: label, jobs });
    return id === data.cv?.targetRoleId ? `${name} · ${t("target")}` : name;
  };
  return (
    <div className="mb-3 flex flex-wrap gap-2.5">
      <select
        aria-label={t("role")}
        value={shown.roleId}
        onChange={(event) => {
          go({ roleId: Number(event.target.value) });
        }}
        className="min-w-0 flex-[1_1_280px] rounded-control border border-line bg-sheet px-3 py-[9px] font-semibold text-ink focus-visible:border-focus focus-visible:outline-1 focus-visible:outline-offset-0 max-md:basis-full md:max-w-[440px]"
      >
        <option value={0}>{nameOf(0, t("allRoles"), data.allJobs)}</option>
        {data.roles
          .toSorted((a, b) => a.label[locale].localeCompare(b.label[locale], locale))
          .map(({ id, label, jobs }) => (
            <option key={id} value={id}>
              {nameOf(id, label[locale], jobs)}
            </option>
          ))}
      </select>
      <ScopeToggles scope={shown} onChange={flip} />
      {data.trends?.status === "ok" && (
        <div className="flex items-center gap-2 max-md:basis-full md:ml-auto">
          <span aria-hidden className="text-label font-semibold text-mute">
            {t("span")}
          </span>
          <ToggleGroup
            label={t("span")}
            value={shown.span ?? FIRST_SPAN}
            onValueChange={(span) => {
              go({ span, skillId: asked.current.skillId ?? null });
            }}
          >
            {SPANS.map((span) => (
              <ToggleGroupItem key={span} value={span}>
                {t(`spans.${span}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}
    </div>
  );
}
