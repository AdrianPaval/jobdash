"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { startTransition, useEffect, useOptimistic, useRef, type FormEvent } from "react";
import { Toggle } from "@/ui/toggle";
import { saveScope } from "../actions";
import { changed, scopeName, type SearchAddress } from "../address";

const TYPING_PAUSE_MS = 300;

/** The query box and the two scope toggles. What they show is in the address, so the page reloads it. */
export function SearchToolbar({ search }: { search: SearchAddress }) {
  const t = useTranslations("jobs");
  const router = useRouter();
  const box = useRef<HTMLInputElement>(null);
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [scope, showScope] = useOptimistic({ remote: search.remote, italy: search.italy });

  const typed = () => box.current?.value.trim() ?? "";
  const find = () => {
    clearTimeout(pause.current);
    if (typed() === search.query) return;
    router.replace(changed(search, { ...scope, query: typed() }), { scroll: false });
  };
  const switchScope = (change: Partial<typeof scope>) => {
    clearTimeout(pause.current);
    const next = { ...scope, ...change };
    startTransition(() => {
      showScope(next);
      router.push(changed(search, { ...next, query: typed() }), { scroll: false });
    });
    // The address already has the choice. If this fails, only the next visit starts without it.
    void saveScope(next).catch(() => undefined);
  };

  useEffect(() => () => clearTimeout(pause.current), []);
  useSlashKey(box);

  // Shows a query that changed by a link or the Back button, and never overwrites what is being typed.
  const wentBack = useRef(false);
  useEffect(() => {
    const onPopState = () => {
      wentBack.current = true;
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  useEffect(() => {
    if (box.current && (wentBack.current || document.activeElement !== box.current))
      box.current.value = search.query;
    wentBack.current = false;
  }, [search.query]);

  return (
    <form
      role="search"
      action="/jobs"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        find();
      }}
      className="mb-3 flex flex-wrap gap-2.5"
    >
      {/* For a search sent before the page is ready. */}
      <input type="hidden" name="scope" value={scopeName(scope)} />
      <label className="flex min-w-0 flex-[1_1_280px] items-center gap-2 rounded-control border border-line bg-sheet px-3 focus-within:border-focus focus-within:outline-1 focus-within:outline-focus">
        <Search aria-hidden size={18} className="flex-none text-mute" />
        <span className="sr-only">{t("query")}</span>
        <input
          ref={box}
          type="search"
          name="q"
          defaultValue={search.query}
          maxLength={200}
          placeholder={t("query")}
          autoComplete="off"
          enterKeyHint="search"
          onChange={() => {
            clearTimeout(pause.current);
            pause.current = setTimeout(find, TYPING_PAUSE_MS);
          }}
          className="min-w-0 flex-1 bg-transparent py-2 text-ellipsis outline-none placeholder:text-mute"
        />
      </label>
      <div role="group" aria-label={t("scope")} className="flex gap-2.5">
        <Toggle isPressed={scope.remote} onClick={() => switchScope({ remote: !scope.remote })}>
          {t("remote")}
        </Toggle>
        <Toggle isPressed={scope.italy} onClick={() => switchScope({ italy: !scope.italy })}>
          {t("italy")}
        </Toggle>
      </div>
    </form>
  );
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input, textarea, select"));

/** "/" goes to the query box from anywhere on the page, but not from behind an open dialog. */
function useSlashKey(box: React.RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTyping(event.target) || document.querySelector("[role=dialog]")) return;
      event.preventDefault();
      box.current?.select();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [box]);
}
