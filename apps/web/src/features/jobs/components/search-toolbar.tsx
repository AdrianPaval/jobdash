"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { startTransition, useEffect, useOptimistic, type FormEvent } from "react";
import { Toggle } from "@/ui/toggle";
import { saveScope } from "../actions";
import { MAX_QUERY_LENGTH, scopeName } from "../address";
import { useSearchNavigation } from "./search-navigation";

const TYPING_PAUSE_MS = 300;

/** The query box and the two scope toggles. What they show is in the address, so the page reloads it. */
export function SearchToolbar() {
  const t = useTranslations("jobs");
  const { search, box, latest, go, find } = useSearchNavigation();
  const [scope, showScope] = useOptimistic({ remote: search.remote, italy: search.italy });
  useSlashKey(box);

  const flip = (filter: "remote" | "italy") => {
    const { remote, italy } = latest();
    const next = { remote, italy, [filter]: !{ remote, italy }[filter] };
    startTransition(() => {
      showScope(next);
      go(next, "push");
    });
    // The address already has the choice. If this fails, only the next visit starts without it.
    void saveScope(next).catch(() => undefined);
  };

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
          maxLength={MAX_QUERY_LENGTH}
          placeholder={t("query")}
          autoComplete="off"
          enterKeyHint="search"
          onChange={() => find(TYPING_PAUSE_MS)}
          className="min-w-0 flex-1 bg-transparent py-[9px] text-ellipsis outline-none placeholder:text-mute"
        />
      </label>
      <div role="group" aria-label={t("scope")} className="flex gap-2.5">
        <Toggle isPressed={scope.remote} onClick={() => flip("remote")}>
          {t("remote")}
        </Toggle>
        <Toggle isPressed={scope.italy} onClick={() => flip("italy")}>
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
