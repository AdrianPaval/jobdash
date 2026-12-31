import type { Role } from "@jobdash/core";
import { useTranslations } from "next-intl";

/** `samples`: nothing on the page is real. `sandbox`: the jobs are, the CV isn't. */
export type DemoKind = "samples" | "sandbox";

/** What to say about the data that someone sees. In production, members and the owner get no label. */
export function demoKindOf(environment: string, role: Role): DemoKind | null {
  if (environment !== "production") return "samples";
  return role === "user" ? "sandbox" : null;
}

export function DemoLabel({ kind }: { kind: DemoKind | null }) {
  const t = useTranslations("shell");
  if (!kind) return null;
  return (
    <span className="inline-block rounded-tag border border-dashed border-mute px-1.5 text-[12px] font-semibold text-ink">
      {t(kind === "samples" ? "demoData" : "sandboxData")}
    </span>
  );
}
