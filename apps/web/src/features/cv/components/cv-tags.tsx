import type { CvSummary } from "@jobdash/core";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";

/** A CV's language, and whether jobs are matched against it or its text can't be read. */
export function CvTags({
  language,
  isActive,
  isDamaged = false,
}: Pick<CvSummary, "language" | "isActive"> & { isDamaged?: boolean }) {
  const t = useTranslations("cvs");
  return (
    <>
      <span className="rounded-tag border border-line px-1.5 text-tag font-bold text-mute">
        <span aria-hidden>{language.toUpperCase()}</span>
        <span className="sr-only">{t(language === "en" ? "english" : "italian")}</span>
      </span>
      {isDamaged && (
        <span className="inline-flex items-center gap-1 rounded-tag border border-ink px-1.5 text-tag font-bold">
          <CircleAlert aria-hidden size={12} />
          {t("repair.tag")}
        </span>
      )}
      {isActive && (
        <span className="rounded-tag border border-ok-line bg-ok-bg px-1.5 text-tag font-bold text-ok">
          {t("active")}
        </span>
      )}
    </>
  );
}
