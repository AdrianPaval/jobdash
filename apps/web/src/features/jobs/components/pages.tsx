import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { ButtonLink } from "@/ui/button";
import { changed, type SearchAddress } from "../address";

/**
 * Previous and next, under the list. They load a whole page, so that reading and Tab start again at
 * the top and not at the end of the new list.
 */
export function Pages({ search, pages }: { search: SearchAddress; pages: number }) {
  const t = useTranslations("jobs");
  const { page } = search;
  if (pages === 1) return null;
  return (
    <nav aria-label={t("pages")} className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      <div>
        {page > 1 && (
          <ButtonLink href={changed(search, { page: page - 1 })} rel="prev">
            <ChevronLeft aria-hidden size={16} />
            {t("previous")}
          </ButtonLink>
        )}
      </div>
      <p className="text-center text-meta text-mute">{t("pageOf", { page, pages })}</p>
      <div className="text-right">
        {page < pages && (
          <ButtonLink href={changed(search, { page: page + 1 })} rel="next">
            {t("next")}
            <ChevronRight aria-hidden size={16} />
          </ButtonLink>
        )}
      </div>
    </nav>
  );
}
