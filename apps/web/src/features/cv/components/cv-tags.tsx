import type { CvSummary } from "@jobdash/core";
import { useTranslations } from "next-intl";

/** A CV's language, and whether jobs are matched against it. */
export function CvTags({ language, isActive }: Pick<CvSummary, "language" | "isActive">) {
  const t = useTranslations("cvs");
  return (
    <>
      <span className="rounded-tag border border-line px-1.5 text-tag font-bold text-mute">
        <span aria-hidden>{language.toUpperCase()}</span>
        <span className="sr-only">{t(language === "en" ? "english" : "italian")}</span>
      </span>
      {isActive && (
        <span className="rounded-tag border border-ok-line bg-ok-bg px-1.5 text-tag font-bold text-ok">
          {t("active")}
        </span>
      )}
    </>
  );
}
