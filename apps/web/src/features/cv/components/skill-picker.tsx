"use client";

import type { SkillOption } from "@jobdash/core";
import { Check, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { findSkills } from "../find-skills";

type Props = {
  options: SkillOption[];
  /** The CV's, not the page's. */
  language: "en" | "it";
  /** The skills that are there already. */
  picked: ReadonlySet<number>;
  /** When these go into a job: the skills of the CV, which are marked. The others get onto it as well. */
  onCv?: ReadonlySet<number>;
  /** How many of the target role's jobs ask for each skill, from 0 to 1. Null when that isn't known. */
  asked?: ReadonlyMap<number, { share: number }> | null;
  onAdd: (skillId: number) => void;
  /** No more fit. The field stays, because the focus may be in it. */
  isFull?: boolean;
  /** No more fit on the CV, so only its own skills can be picked. */
  isCvFull?: boolean;
  autoFocus?: boolean;
  id?: string;
  describedBy?: string;
};

/** Finds a skill in the fixed list as you type. Adding one leaves the focus here, ready for the next. */
export function SkillPicker(props: Props) {
  const {
    options,
    language,
    picked,
    onCv,
    asked,
    onAdd,
    isFull = false,
    isCvFull,
    autoFocus,
  } = props;
  const t = useTranslations("cvs.picker");
  const label = t(onCv ? "tagLabel" : "label");
  const id = useId();
  const box = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [lastAdded, setLastAdded] = useState("");
  const isAsking = isOpen && query.trim() !== "";
  const found = isAsking ? findSkills(options, query) : [];
  const hasList = found.length > 0;
  const maxHeight = useRoomBelow(box, hasList);
  const otherLanguage = language === "en" ? "it" : "en";

  const isBlocked = ({ id: skillId }: SkillOption) =>
    isFull || picked.has(skillId) || (isCvFull === true && !onCv?.has(skillId));
  const markOf = ({ id: skillId }: SkillOption) => {
    if (onCv && picked.has(skillId)) return t("tagged");
    return picked.has(skillId) || onCv?.has(skillId) ? t("onCv") : null;
  };
  const add = (option: SkillOption | undefined) => {
    if (!option || isBlocked(option)) return;
    onAdd(option.id);
    setLastAdded(option.label[language]);
    setQuery("");
    setActive(0);
  };
  const moveTo = (index: number) => {
    setActive(index);
    document.getElementById(`${id}-${index}`)?.scrollIntoView({ block: "nearest" });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      add(found[active]);
    } else if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      setIsOpen(false);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!hasList) setIsOpen(true);
      else moveTo((active + (event.key === "ArrowDown" ? 1 : -1) + found.length) % found.length);
    }
  };

  return (
    <div className="relative">
      <label className="flex min-h-10 items-center gap-2 rounded-control border border-mute bg-sheet px-3 focus-within:border-focus focus-within:outline-1 focus-within:outline-focus">
        <Search aria-hidden size={18} className="flex-none text-mute" />
        <span className="sr-only">{label}</span>
        <input
          ref={box}
          id={props.id}
          aria-describedby={props.describedBy}
          role="combobox"
          aria-expanded={hasList}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={hasList ? `${id}-${active}` : undefined}
          value={query}
          placeholder={t(onCv ? "tagPlaceholder" : "placeholder")}
          autoFocus={autoFocus}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          onChange={({ target }) => {
            setQuery(target.value);
            setActive(0);
            setIsOpen(true);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            setIsOpen(false);
          }}
          className="min-w-0 flex-1 bg-transparent py-[9px] text-ellipsis outline-none placeholder:text-mute"
        />
      </label>
      <p role="status" className="sr-only">
        {isAsking
          ? t("results", { count: found.length })
          : lastAdded && t("added", { skill: lastAdded })}
      </p>
      <ul
        id={`${id}-list`}
        role="listbox"
        aria-label={label}
        hidden={!hasList}
        style={{ maxHeight }}
        // Keeps the focus, and with it a phone's keyboard, in the field.
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        className="absolute inset-x-0 top-full z-20 mt-1 overflow-y-auto overscroll-contain rounded-control border border-mute bg-sheet"
      >
        {found.map((option, index) => {
          const other = option.label[otherLanguage];
          const share = asked?.get(option.id)?.share;
          const mark = markOf(option);
          return (
            <li
              key={option.id}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === active}
              aria-disabled={isBlocked(option)}
              onClick={() => {
                add(option);
              }}
              className="flex min-h-10 cursor-pointer flex-wrap items-center gap-x-2 border-b border-line-soft px-3 py-1.5 last:border-0 hover:bg-hover aria-disabled:cursor-default aria-disabled:text-mute aria-selected:bg-selected"
            >
              <b>{option.label[language]}</b>{" "}
              {other !== option.label[language] && <span className="text-mute">{other}</span>}
              {mark ? (
                <span className="ml-auto flex items-center gap-1 text-meta">
                  <Check aria-hidden size={14} />
                  {mark}
                </span>
              ) : (
                share !== undefined && (
                  <span className="ml-auto text-meta text-mute">{t("asked", { share })}</span>
                )
              )}
            </li>
          );
        })}
      </ul>
      {isAsking && !hasList && (
        <p className="mt-1.5 text-meta [overflow-wrap:anywhere] text-mute">
          {t("none", { query: query.trim() })}
        </p>
      )}
    </div>
  );
}

const LIST_HEIGHT = 320;
/** One option, which is all that fits above the keyboard of a phone held sideways. The rest scrolls. */
const MIN_HEIGHT = 42;
/** The same as the "phone" variant in globals.css. */
const PHONE = "(width < 48rem) or (height < 30rem)";

/**
 * How high the list may be, so that it ends above a phone's keyboard. The keyboard covers the page
 * without resizing it: only the visual viewport knows. On a phone the field first moves to the top.
 */
function useRoomBelow(box: RefObject<HTMLInputElement | null>, isOpen: boolean) {
  const [room, setRoom] = useState(LIST_HEIGHT);
  useLayoutEffect(() => {
    const view = window.visualViewport;
    if (!isOpen || !view) return;
    const measure = () => {
      const bottom = (box.current?.getBoundingClientRect().bottom ?? 0) - view.offsetTop;
      setRoom(Math.max(MIN_HEIGHT, Math.min(LIST_HEIGHT, view.height - bottom - 8)));
    };
    const makeRoom = () => {
      if (window.matchMedia(PHONE).matches) box.current?.scrollIntoView({ block: "start" });
      measure();
    };
    makeRoom();
    view.addEventListener("resize", makeRoom);
    view.addEventListener("scroll", measure);
    window.addEventListener("scroll", measure);
    return () => {
      view.removeEventListener("resize", makeRoom);
      view.removeEventListener("scroll", measure);
      window.removeEventListener("scroll", measure);
    };
  }, [box, isOpen]);
  return room;
}
