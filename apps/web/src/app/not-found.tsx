import { getTranslations } from "next-intl/server";
import { PublicShell } from "@/features/shell/components/app-shell";

export default async function NotFound() {
  const t = await getTranslations("notFound");
  return (
    <PublicShell>
      <h1 className="mb-1 font-display text-title font-bold">{t("title")}</h1>
      <p className="mb-4 text-pretty text-mute">{t("text")}</p>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load leaves this error page */}
      <a href="/" className="font-semibold underline underline-offset-2">
        {t("home")}
      </a>
    </PublicShell>
  );
}
