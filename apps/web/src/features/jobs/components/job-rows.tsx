"use client";

import {
  createContext,
  useContext,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { SearchLink } from "./search-navigation";

/** The one row whose links are in the tab order. */
const CurrentRow = createContext<number | null>(null);

const isShown = (element: HTMLElement) => element.offsetParent !== null;

/** The links that open a job, one per row. The table and the phone's list each have theirs; one shows. */
const openers = (within: Document | HTMLElement) =>
  [...within.querySelectorAll<HTMLElement>("a[data-job]")].filter(isShown);

/** Gives the focus back to a job's row, or if it isn't on this page, to the first one. */
export function focusRow(job: number | null) {
  const all = openers(document);
  (all.find((link) => link.dataset.job === String(job)) ?? all[0])?.focus();
}

type RowsProps = { ids: number[]; openJob: number | null; children: ReactNode };

/** The rows as one tab stop: ↑ ↓ Home End move between them, and a click anywhere opens one. */
export function JobRows({ ids, openJob, children }: RowsProps) {
  const [focused, setFocused] = useState(openJob);
  const current = [focused, openJob].find((id) => id !== null && ids.includes(id)) ?? ids[0];

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const target = event.target as HTMLElement;
    if (event.key === " " && target.matches("a[data-job]")) {
      event.preventDefault();
      target.click();
      return;
    }
    const row = target.closest("[data-row]");
    const all = openers(event.currentTarget);
    const at = all.findIndex((link) => row?.contains(link));
    if (at < 0) return;
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    all[next]?.focus();
  };
  const onClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    if (target.closest("a, button") || window.getSelection()?.toString()) return;
    target.closest("[data-row]")?.querySelector<HTMLElement>("a[data-job]")?.click();
  };
  return (
    <CurrentRow value={current ?? null}>
      <div
        onKeyDown={onKeyDown}
        onClick={onClick}
        onFocus={({ target }) => {
          const row = target.closest<HTMLElement>("[data-row]");
          if (row) setFocused(Number(row.dataset.row));
        }}
      >
        {children}
      </div>
    </CurrentRow>
  );
}

const useTabIndex = (job: number) => (useContext(CurrentRow) === job ? 0 : -1);

/** The title of a row, which opens its job. The row draws the focus ring. */
export function OpenJobLink({
  job,
  ...props
}: ComponentProps<typeof SearchLink> & { job: number }) {
  return <SearchLink data-job={job} tabIndex={useTabIndex(job)} {...props} />;
}

/** A button in a row. Like a link, it is reached only from its own row. */
export function RowButton({ job, ...props }: ComponentProps<"button"> & { job: number }) {
  return <button type="button" tabIndex={useTabIndex(job)} {...props} />;
}

/** A link in a row to another page of ours. */
export function RowPageLink({ job, ...props }: ComponentProps<typeof Link> & { job: number }) {
  return <Link prefetch={false} tabIndex={useTabIndex(job)} {...props} />;
}

/** Any other link in a row: Tab reaches it only from its own row. */
export function RowLink({ job, ...props }: ComponentProps<"a"> & { job: number }) {
  return <a tabIndex={useTabIndex(job)} {...props} />;
}
