import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

/** On top of the pages that are reached from Account and have no item in the navigation. */
export function BackToAccount() {
  const t = useTranslations("shell");
  return (
    <Link
      href="/account"
      className="mb-1 inline-flex min-h-6 items-center gap-1 text-meta font-semibold text-mute underline-offset-2 hover:text-ink hover:underline"
    >
      <ArrowLeft aria-hidden size={14} className="flex-none" />
      {t("backToAccount")}
    </Link>
  );
}
