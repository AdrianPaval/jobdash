"use client";

import {
  ChartLine,
  CircleUser,
  Database,
  Ellipsis,
  FileText,
  ListOrdered,
  Mail,
  Search,
  Ticket,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Tooltip } from "@/ui/tooltip";

type Item = {
  name:
    | "search"
    | "applyNext"
    | "applications"
    | "insights"
    | "cvs"
    | "sources"
    | "account"
    | "invites"
    | "more";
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
const ACCOUNT: Item = { name: "account", icon: CircleUser, href: "/account" };
const MORE: Item = { name: "more", icon: Ellipsis, href: "/more" };

const INVITES: Item = { name: "invites", icon: Ticket, href: "/admin/invites" };

/** What the owner's page of invites is called. Missing for everyone else, who must not learn of it (ADR 0021). */
type OwnerItems = { invites: string | undefined };
const forOwner = ({ invites }: OwnerItems) => (invites ? [INVITES] : []);

function useIsCurrent() {
  const path = usePathname();
  return (href: string) => path === href || path.startsWith(`${href}/`);
}

/** The items' names. The owner's comes from the server, because every visitor receives the shell's texts. */
function useLabel(invites = "") {
  const t = useTranslations("shell");
  return (name: Item["name"]) => (name === "invites" ? invites : t(name));
}

/** What an item is called: Apply next also says how many jobs wait there, as in "Apply next, 5". */
function useNameOf(waiting: number, invites?: string) {
  const label = useLabel(invites);
  return (name: Item["name"]) =>
    name === "applyNext" && waiting > 0 ? `${label(name)}, ${waiting}` : label(name);
}

/** The yellow count, for the eyes only: the item's name has it too. */
function Count({ waiting, className }: { waiting: number; className: string }) {
  if (waiting === 0) return null;
  return (
    <span
      aria-hidden
      className={`min-w-[18px] rounded-chip bg-postal-yellow px-[5px] text-center text-tag leading-[18px] font-bold text-on-yellow ${className}`}
    >
      {waiting}
    </span>
  );
}

const RAIL_ITEM =
  "flex w-full items-center gap-[11px] rounded-control px-2.5 py-[9px] text-left leading-tight font-semibold max-xl:justify-center max-xl:p-[11px]";

/** The rail's pages. Between 768 and 1279px only the icons show, with the names in tooltips. */
export function RailItems({ waiting, invites }: { waiting: number } & OwnerItems) {
  const t = useTranslations("shell");
  const label = useLabel(invites);
  const nameOf = useNameOf(waiting, invites);
  const isCurrent = useIsCurrent();
  return (
    <ul className="flex flex-col gap-0.5">
      {[SEARCH, APPLY_NEXT, APPLICATIONS, INSIGHTS, CVS, SOURCES, ACCOUNT, ...forOwner({ invites })].map(
        ({ name, icon: Icon, href }) => (
          <li key={name}>
            {href ? (
              <Tooltip text={nameOf(name)} className="xl:hidden">
                <Link
                  href={href}
                  aria-current={isCurrent(href) ? "page" : undefined}
                  className={`${RAIL_ITEM} relative hover:bg-on-rail/6 aria-[current=page]:bg-rail-raised aria-[current=page]:text-on-rail`}
                >
                  <Icon aria-hidden size={18} className="flex-none" />
                  <span aria-hidden className="max-xl:hidden">
                    {label(name)}
                  </span>
                  <span className="sr-only">{nameOf(name)}</span>
                  {name === "applyNext" && (
                    <Count
                      waiting={waiting}
                      className="ml-auto max-xl:absolute max-xl:top-0.5 max-xl:left-[22px]"
                    />
                  )}
                </Link>
              </Tooltip>
            ) : (
              <Tooltip text={`${label(name)} · ${t("later")}`} className="xl:hidden">
                <LaterItem name={label(name)} later={t("later")} icon={Icon} onRail />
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
export function MoreItems({ invites }: OwnerItems) {
  const t = useTranslations("shell");
  const label = useLabel(invites);
  return (
    <ul className="divide-y divide-line-soft rounded-sheet border border-line bg-sheet">
      {[ACCOUNT, ...forOwner({ invites }), SOURCES, APPLICATIONS, INSIGHTS].map(
        ({ name, icon: Icon, href }) => (
          <li key={name}>
            {href ? (
              <Link
                href={href}
                className="flex items-center gap-[11px] px-4 py-3 font-semibold hover:bg-hover focus-visible:-outline-offset-2"
              >
                <Icon aria-hidden size={18} className="flex-none" />
                {label(name)}
              </Link>
            ) : (
              <LaterItem name={label(name)} later={t("later")} icon={Icon} />
            )}
          </li>
        ),
      )}
    </ul>
  );
}

/** The phone's four tabs. */
export function TabItems({ waiting }: { waiting: number }) {
  const t = useTranslations("shell");
  const nameOf = useNameOf(waiting);
  const isCurrent = useIsCurrent();
  return (
    <ul className="grid grid-cols-4">
      {[SEARCH, APPLY_NEXT, CVS, MORE].map(({ name, icon: Icon, href = "" }) => (
        <li key={name}>
          <Link
            href={href}
            aria-current={isCurrent(href) ? "page" : undefined}
            className="relative flex flex-col items-center gap-0.5 px-0.5 pt-2 pb-[9px] text-center text-[11.5px] leading-tight font-semibold text-mute focus-visible:-outline-offset-2 aria-[current=page]:text-ink"
          >
            <Icon aria-hidden size={18} />
            <span aria-hidden>{t(name)}</span>
            <span className="sr-only">{nameOf(name)}</span>
            {name === "applyNext" && (
              <Count waiting={waiting} className="absolute top-1 left-[calc(50%+5px)]" />
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
