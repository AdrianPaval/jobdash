"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react";
import { addressOf, changed, type SearchAddress } from "../address";

type Changes = Partial<SearchAddress>;

type Navigation = {
  /** The search on the screen. */
  search: SearchAddress;
  box: RefObject<HTMLInputElement | null>;
  /** The search last asked for, with what is in the query box now. */
  latest: () => SearchAddress;
  /** Asks for another search. It starts from the latest one, so that nothing is lost on a slow line. */
  go: (changes: Changes, how: "push" | "replace") => void;
  /** Asks for what is in the query box, at once or after a pause in the typing. */
  find: (pauseMs?: number) => void;
};

const NavigationContext = createContext<Navigation | null>(null);

export function useSearchNavigation() {
  const navigation = useContext(NavigationContext);
  if (!navigation) throw new Error("This only works inside SearchNavigation");
  return navigation;
}

/** Every control that changes the search goes through this. */
export function SearchNavigation({
  search,
  children,
}: {
  search: SearchAddress;
  children: ReactNode;
}) {
  const router = useRouter();
  const box = useRef<HTMLInputElement>(null);
  const asked = useRef(search);
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wentBack = useRef(false);

  const stopPause = () => {
    clearTimeout(pause.current);
    pause.current = undefined;
  };
  const latest = () => {
    const query = box.current?.value.trim() ?? asked.current.query;
    if (query === asked.current.query) return asked.current;
    return { ...asked.current, query, page: 1, job: null };
  };
  const go: Navigation["go"] = (changes, how) => {
    stopPause();
    const from = latest();
    // A page number is of the list on the screen, so it means nothing in another one.
    const isSameList = changed(from, {}) === changed(search, {});
    const next = { ...from, page: 1, job: null, ...changes, ...(isSameList ? {} : { page: 1 }) };
    if (changes.query !== undefined && box.current) box.current.value = changes.query;
    asked.current = next;
    router[how](addressOf(next), { scroll: false });
  };
  const findNow = () => {
    stopPause();
    if (latest() !== asked.current) go({}, "replace");
  };
  const find = (pauseMs = 0) => {
    wentBack.current = false;
    stopPause();
    if (pauseMs) pause.current = setTimeout(findNow, pauseMs);
    else findNow();
  };

  useEffect(() => {
    const onPopState = () => {
      stopPause();
      wentBack.current = true;
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      stopPause();
    };
  }, []);

  // Shows a query that changed by a link or the Back button, and never overwrites what is being typed.
  useEffect(() => {
    asked.current = search;
    const isTyping = pause.current !== undefined || document.activeElement === box.current;
    if (box.current && (wentBack.current || !isTyping)) box.current.value = search.query;
    wentBack.current = false;
  }, [search]);

  return (
    <NavigationContext value={{ search, box, latest, go, find }}>{children}</NavigationContext>
  );
}

type LinkProps = Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { changes: Changes };

/** A link to a changed search: from its first page and with no job open, unless told otherwise. */
export function SearchLink({ changes, replace = false, ...props }: LinkProps) {
  const { search, go } = useSearchNavigation();
  return (
    <Link
      href={changed(search, changes)}
      scroll={false}
      prefetch={false}
      onNavigate={(event) => {
        event.preventDefault();
        go(changes, replace ? "replace" : "push");
      }}
      {...props}
    />
  );
}
