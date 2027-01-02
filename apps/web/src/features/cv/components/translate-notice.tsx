import { Languages, X } from "lucide-react";
import { useTranslations } from "next-intl";

type Props = { source: string; language: "en" | "it"; onDismiss: () => void };

/** Over a copy in another language, until its text is edited (ADR 0026). */
export function TranslateNotice({ source, language, onDismiss }: Props) {
  const t = useTranslations("cvs");
  return (
    <div
      role="note"
      className="my-2 flex max-w-[780px] items-center gap-2.5 rounded-sheet border border-dashed border-mute bg-sheet py-1.5 pr-1.5 pl-3.5"
    >
      <Languages aria-hidden size={18} className="flex-none text-mute" />
      <p className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">
        {t(language === "en" ? "translateToEnglish" : "translateToItalian", { name: source })}
      </p>
      <button
        type="button"
        onClick={onDismiss}
        className="grid size-8 flex-none place-items-center rounded-control text-mute hover:bg-hover hover:text-ink phone:size-10"
      >
        <X aria-hidden size={16} />
        <span className="sr-only">{t("dismiss")}</span>
      </button>
    </div>
  );
}
