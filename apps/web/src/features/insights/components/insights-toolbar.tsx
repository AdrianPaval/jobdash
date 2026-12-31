"use client";

import type { MarketInsights, Scope } from "@jobdash/core";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { startTransition, useEffect, useOptimistic, useRef } from "react";
import { ScopeToggles } from "@/features/jobs/components/scope-toggles";
import { addressOf, type Market } from "../address";

type Props = {
  /** What the page shows. */
  market: Market & { roleId: number };
  data: Pick<MarketInsights, "roles" | "allJobs" | "targetRoleId">;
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

  const go = (changes: Partial<Market & { roleId: number }>) => {
    const next = { ...asked.current, ...changes };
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
    return id === data.targetRoleId ? `${name} · ${t("target")}` : name;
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
    </div>
  );
}
