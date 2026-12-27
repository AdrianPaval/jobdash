"use client";

import {
  ChartLine,
  Database,
  Ellipsis,
  FileText,
  ListOrdered,
  Mail,
  Search,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Tooltip } from "@/ui/tooltip";

type Item = {
  name: "search" | "applyNext" | "applications" | "insights" | "cvs" | "sources" | "more";
  icon: LucideIcon;
  /** Missing while the page isn't built yet. */
  href?: string;
};

const SEARCH: Item = { name: "search", icon: Search, href: "/jobs" };
const APPLY_NEXT: Item = { name: "applyNext", icon: ListOrdered, href: "/apply-next" };
const APPLICATIONS: Item = { name: "applications", icon: Mail };
const INSIGHTS: Item = { name: "insights", icon: ChartLine };
const CVS: Item = { name: "cvs", icon: FileText, href: "/cvs" };
const SOURCES: Item = { name: "sources", icon: Database, href: "/sources" };
const MORE: Item = { name: "more", icon: Ellipsis, href: "/more" };

function useIsCurrent() {
  const path = usePathname();
  return (href: string) => path === href || path.startsWith(`${href}/`);
}

const RAIL_ITEM =
  "flex w-full items-center gap-[11px] rounded-control px-2.5 py-[9px] text-left leading-tight font-semibold max-xl:justify-center max-xl:p-[11px]";

/** The rail's pages. Between 768 and 1279px only the icons show, with the names in tooltips. */
export function RailItems() {
  const t = useTranslations("shell");
  const isCurrent = useIsCurrent();
  return (
    <ul className="flex flex-col gap-0.5">
      {[SEARCH, APPLY_NEXT, APPLICATIONS, INSIGHTS, CVS, SOURCES].map(
        ({ name, icon: Icon, href }) => (
          <li key={name}>
            {href ? (
              <Tooltip text={t(name)} className="xl:hidden">
                <Link
                  href={href}
                  aria-current={isCurrent(href) ? "page" : undefined}
                  className={`${RAIL_ITEM} hover:bg-on-rail/6 aria-[current=page]:bg-rail-raised aria-[current=page]:text-on-rail`}
                >
                  <Icon aria-hidden size={18} className="flex-none" />
                  <span className="max-xl:sr-only">{t(name)}</span>
                </Link>
              </Tooltip>
            ) : (
              <Tooltip text={`${t(name)} · ${t("later")}`} className="xl:hidden">
                <LaterItem name={t(name)} later={t("later")} icon={Icon} onRail />
              </Tooltip>
            )}
          </li>
        ),
      )}
    </ul>
  );
}

type LaterItemProps = { name: string; later: string; icon: LucideIcon; onRail?: boolean };

/** A page that isn't built yet: visible, but it goes nowhere. On the rail it takes the focus, for its tooltip. */
function LaterItem({ name, later, icon: Icon, onRail, ...fromTooltip }: LaterItemProps) {
  const hidden = onRail ? "max-xl:sr-only" : "";
  return (
    <span
      role="link"
      aria-disabled
      tabIndex={onRail ? 0 : undefined}
      className={`opacity-70 ${onRail ? RAIL_ITEM : "flex items-center gap-[11px] px-4 py-3 font-semibold"}`}
      {...fromTooltip}
    >
      <Icon aria-hidden size={18} className="flex-none" />
      <span className={hidden}>{name}</span>{" "}
      <span className={`ml-auto text-tag font-normal ${hidden}`}>{later}</span>
    </span>
  );
}

/** What the phone's tab bar has no room for. */
export function MoreItems() {
  const t = useTranslations("shell");
  return (
    <ul className="divide-y divide-line-soft rounded-sheet border border-line bg-sheet">
      {[SOURCES, APPLICATIONS, INSIGHTS].map(({ name, icon: Icon, href }) => (
        <li key={name}>
          {href ? (
            <Link
              href={href}
              className="flex items-center gap-[11px] px-4 py-3 font-semibold hover:bg-hover focus-visible:-outline-offset-2"
            >
              <Icon aria-hidden size={18} className="flex-none" />
              {t(name)}
            </Link>
          ) : (
            <LaterItem name={t(name)} later={t("later")} icon={Icon} />
          )}
        </li>
      ))}
    </ul>
  );
}

/** The phone's four tabs. */
export function TabItems() {
  const t = useTranslations("shell");
  const isCurrent = useIsCurrent();
  return (
    <ul className="grid grid-cols-4">
      {[SEARCH, APPLY_NEXT, CVS, MORE].map(({ name, icon: Icon, href = "" }) => (
        <li key={name}>
          <Link
            href={href}
            aria-current={isCurrent(href) ? "page" : undefined}
            className="flex flex-col items-center gap-0.5 px-0.5 pt-2 pb-[9px] text-center text-[11.5px] leading-tight font-semibold text-mute focus-visible:-outline-offset-2 aria-[current=page]:text-ink"
          >
            <Icon aria-hidden size={18} />
            {t(name)}
          </Link>
        </li>
      ))}
    </ul>
  );
}
