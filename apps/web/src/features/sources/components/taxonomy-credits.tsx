import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

const LINKS = {
  esco: "https://esco.ec.europa.eu",
  onet: "https://www.onetcenter.org/database.html",
  licence: "https://creativecommons.org/licenses/by/4.0/",
};

/** Where the names of skills and roles come from, in the words that ESCO and O*NET ask for (ADR 0017). */
export function TaxonomyCredits() {
  const t = useTranslations("sources.taxonomy");
  const link = (href: string) => (text: ReactNode) => (
    <a
      href={href}
      rel="noopener"
      target="_blank"
      className="inline-flex min-h-6 items-center text-ink underline underline-offset-2"
    >
      {text}
    </a>
  );
  return (
    <section className="mt-6 max-w-[720px]">
      <h2 className="text-row-title font-bold">{t("title")}</h2>
      <p className="mt-1 text-meta text-mute">{t.rich("esco", { esco: link(LINKS.esco) })}</p>
      <p className="mt-1 text-meta text-mute">
        {t.rich("onet", { onet: link(LINKS.onet), licence: link(LINKS.licence) })}
      </p>
    </section>
  );
}
