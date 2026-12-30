import type { SandboxStatus } from "@jobdash/core";
import { useLocale, useTranslations } from "next-intl";
import { formatDate } from "@/i18n/format-date";
import { SECTION_HEADING } from "@/ui/section-heading";
import { LoadDemoData, ResetSandbox } from "./sandbox-button";

type Props = {
  persona: string;
  sandbox: Pick<SandboxStatus, "deletesOn" | "isEmpty" | "isSeeded">;
};

/** The Account page's part for guests: until when their data stays, and how to start again. */
export function SandboxSection({ persona, sandbox: { deletesOn, isEmpty, isSeeded } }: Props) {
  const t = useTranslations("sandbox");
  const date = formatDate(deletesOn, useLocale());
  return (
    <section
      aria-labelledby="sandbox"
      className="max-w-[720px] rounded-sheet border border-line bg-sheet px-4 py-4 md:px-5"
    >
      <h2 id="sandbox" className={`${SECTION_HEADING} mb-2`}>
        {t("title")}
      </h2>
      <div className="mb-3.5 flex max-w-[65ch] flex-col gap-1 text-pretty">
        <p>{isEmpty ? t("missing") : isSeeded ? t("about", { persona }) : t("aboutOwn")}</p>
        <p>{t("deletesOn", { date })}</p>
        <p>{t("yours")}</p>
      </div>
      {isEmpty ? <LoadDemoData /> : <ResetSandbox />}
    </section>
  );
}
