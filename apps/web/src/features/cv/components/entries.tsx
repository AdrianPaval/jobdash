import type { CvLimits } from "@jobdash/core";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { useToast } from "@/ui/toast";
import { entryFieldId } from "../checks";
import {
  moveEntry,
  newEntry,
  newId,
  printDates,
  problemOf,
  settle,
  shortUrl,
  sortByDate,
  type Entry,
  type Section,
} from "../entries";
import type { TagTools } from "./entry-tags";
import { EntryTray, type TrayField } from "./entry-tray";
import { HEADINGS } from "../looks";
import type { PrintWords, Template } from "./paper-page";
import { PaperField } from "./paper-field";

type Props = {
  template: Template;
  section: Section;
  entries: Entry[];
  /** The names of an entry's skills, as they print. Null when they don't. */
  tagsOf: ((tags: number[]) => string) | null;
  /** Changes the entries as they are now, and saves them. */
  change: (update: (entries: Entry[]) => Entry[]) => void;
  /** The entry that is worked on, in any section. */
  selected: string | null;
  onSelect: (id: string | null) => void;
  language: "en" | "it";
  words: PrintWords;
  limits: CvLimits["entry"];
  tags: TagTools;
  /** While a date or an address is typed, nothing is wrong with it yet. */
  onTyping: (isTyping: boolean) => void;
};

export const ADD =
  "flex min-h-8 w-full items-center justify-center gap-1.5 rounded-control border border-dashed border-mute px-2 py-1 font-ui font-semibold text-mute hover:bg-hover hover:text-ink";

/**
 * One of the CV's lists on the page, such as its jobs. The entry that is worked on has a tray under it,
 * with what isn't typed on paper.
 */
export function Entries(props: Props) {
  const { template, section, entries, change, selected, language, words, limits, onTyping } = props;
  const max = limits.count[section];
  const t = useTranslations("cvs");
  const showToast = useToast();
  const [news, setNews] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const placeOf = (entry: string, part: string) => entryFieldId(section, entry, part);
  const keyOf = (entry: string) => `${section}-${entry}`;
  const select = (entry: string | null) => {
    props.onSelect(entry === null ? null : keyOf(entry));
  };
  const titleOf = ({ title, subtitle }: Entry) =>
    [title.trim(), subtitle.trim()].filter(Boolean).join(" · ") || t(`section.${section}.untitled`);

  /** Makes a change, and moves the focus to what is there after it. */
  const changeAndFocus = (makeChange: () => void, target: () => string) => {
    flushSync(makeChange);
    document.getElementById(target())?.focus();
  };

  // A tray that closes moves what is under it. So a press only selects once the button is up again,
  // or it would end beside what it started on.
  const isPressed = useRef(false);
  const selectFocused = useEffectEvent(() => {
    const entry = document.activeElement?.closest<HTMLElement>("[data-entry]");
    if (entry && list.current?.contains(entry)) props.onSelect(entry.dataset.entry ?? null);
  });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const down = () => {
      isPressed.current = true;
    };
    const up = () => {
      isPressed.current = false;
      timer = setTimeout(() => {
        selectFocused();
      });
    };
    document.addEventListener("pointerdown", down, { capture: true });
    document.addEventListener("pointerup", up, { capture: true });
    document.addEventListener("pointercancel", up, { capture: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", down, { capture: true });
      document.removeEventListener("pointerup", up, { capture: true });
      document.removeEventListener("pointercancel", up, { capture: true });
    };
  }, []);

  const edit = (id: string, changes: Partial<Entry>) => {
    change((all) =>
      all.map((one) => (one.id === id ? settle({ ...one, ...changes }, limits.url) : one)),
    );
  };
  const add = () => {
    const entry = newEntry();
    changeAndFocus(
      () => {
        change((all) => [...all, entry]);
        select(entry.id);
      },
      () => placeOf(entry.id, "title"),
    );
  };
  const move = (entry: Entry, by: -1 | 1) => {
    const moved = moveEntry(entries, entry.id, by);
    if (moved === entries) return;
    const { activeElement } = document;
    flushSync(() => {
      change((all) => moveEntry(all, entry.id, by));
      setNews(
        t("entry.moved", {
          position: moved.findIndex((one) => one.id === entry.id) + 1,
          count: moved.length,
        }),
      );
    });
    // It moved with its entry, which may have taken the focus away.
    if (activeElement instanceof HTMLElement) activeElement.focus();
  };
  const sort = () => {
    const { activeElement } = document;
    flushSync(() => {
      change(sortByDate);
      setNews(t("entry.sorted"));
    });
    if (activeElement instanceof HTMLElement) activeElement.focus();
  };
  const remove = (entry: Entry) => {
    const index = entries.findIndex((one) => one.id === entry.id);
    const next = entries[index + 1] ?? entries[index - 1];
    changeAndFocus(
      () => {
        change((all) => all.filter((one) => one.id !== entry.id));
        select(next?.id ?? null);
      },
      () => (next ? placeOf(next.id, "title") : placeOf("new", "add")),
    );
    showToast(t("entry.removed", { entry: titleOf(entry) }), {
      label: t("entry.undo"),
      run: () => {
        changeAndFocus(
          () => {
            change((all) =>
              all.some((one) => one.id === entry.id) ? all : all.toSpliced(index, 0, entry),
            );
            select(entry.id);
          },
          () => placeOf(entry.id, "title"),
        );
      },
    });
  };

  const addHighlight = (entry: Entry, after = entry.highlights.length) => {
    if (entry.highlights.length >= limits.highlights) return;
    const key = newId();
    changeAndFocus(
      () => {
        edit(entry.id, { highlights: entry.highlights.toSpliced(after, 0, { key, text: "" }) });
      },
      () => placeOf(entry.id, key),
    );
  };
  const onHighlightKey = (entry: Entry, index: number, event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") addHighlight(entry, index + 1);
    if (event.key !== "Backspace" || entry.highlights[index]?.text !== "") return;
    event.preventDefault();
    const next = entry.highlights[index - 1] ?? entry.highlights[index + 1];
    changeAndFocus(
      () => {
        edit(entry.id, { highlights: entry.highlights.toSpliced(index, 1) });
      },
      () => placeOf(entry.id, next?.key ?? "text"),
    );
  };

  const show = (entry: Entry, index: number) => {
    const isSelected = keyOf(entry.id) === selected;
    const problem = problemOf(entry);
    const tech = props.tagsOf?.(entry.skillIds);
    const dates = printDates(section, entry.dates, language, words.present);
    const place = (part: string) => placeOf(entry.id, part);
    return (
      <div
        key={entry.id}
        data-entry={keyOf(entry.id)}
        role="group"
        aria-label={titleOf(entry)}
        aria-current={isSelected ? "true" : undefined}
        onFocus={() => {
          if (!isPressed.current) select(entry.id);
        }}
        onClick={() => {
          select(entry.id);
        }}
        onKeyDown={(event) => {
          if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
          event.preventDefault();
          move(entry, event.key === "ArrowUp" ? -1 : 1);
        }}
        className={`mb-2 rounded-control border ${isSelected ? "border-ink bg-[#fafbfe]" : "border-transparent hover:border-line-soft"}`}
      >
        <div className="flex flex-wrap items-start pt-1">
          <PaperField
            id={place("title")}
            label={t(`section.${section}.title`)}
            value={entry.title}
            max={limits.title}
            onChange={(title) => {
              edit(entry.id, { title });
            }}
            className="font-bold"
          />
          <span aria-hidden className="py-0.5">
            ·
          </span>
          <PaperField
            id={place("subtitle")}
            label={t(`section.${section}.subtitle`)}
            value={entry.subtitle}
            max={limits.title}
            onChange={(subtitle) => {
              edit(entry.id, { subtitle });
            }}
          />
          <button
            type="button"
            aria-label={t(section === "certifications" ? "entry.issuedOn" : "entry.datesOf", {
              dates: dates || t("entry.noDates"),
            })}
            onClick={() => {
              changeAndFocus(
                () => {
                  select(entry.id);
                },
                () => place("start"),
              );
            }}
            className={`mr-0.5 ml-auto min-h-6 rounded-hair border border-dashed px-1 hover:border-mute ${problem ? "border-ink" : isSelected ? "border-mute" : "border-transparent"} ${dates ? "" : "text-mute"}`}
          >
            {dates || t(section === "certifications" ? "entry.issued" : "entry.dates")}
          </button>
        </div>
        {[entry.location.trim(), entry.url && shortUrl(entry.url)].filter(Boolean).map((line) => (
          <p key={line} className="px-1 text-[0.93em] [overflow-wrap:anywhere] text-mute">
            {line}
          </p>
        ))}
        {section !== "certifications" && (isSelected || entry.text) && (
          <PaperField
            id={place("text")}
            label={t(`section.${section}.text`)}
            value={entry.text}
            max={limits.long}
            isLong
            onChange={(text) => {
              edit(entry.id, { text });
            }}
            className="!block"
          />
        )}
        {entry.highlights.length > 0 && (
          <ul className="list-disc pl-5">
            {entry.highlights.map(({ key, text }, position) => (
              <li key={key}>
                <PaperField
                  id={place(key)}
                  label={t("entry.highlight", { number: position + 1 })}
                  value={text}
                  max={limits.highlight}
                  onChange={(value) => {
                    edit(entry.id, {
                      highlights: entry.highlights.map((one) =>
                        one.key === key ? { key, text: value } : one,
                      ),
                    });
                  }}
                  onKeyDown={(event) => {
                    onHighlightKey(entry, position, event);
                  }}
                  className="!block"
                />
              </li>
            ))}
          </ul>
        )}
        {tech && (
          <p className="px-1 text-[0.93em] [overflow-wrap:anywhere] text-mute">
            {words.tech}: {tech}
          </p>
        )}
        {isSelected && (
          <EntryTray
            section={section}
            entry={entry}
            title={titleOf(entry)}
            index={index}
            count={entries.length}
            problem={problem}
            limits={limits}
            tags={props.tags}
            hasTagsPrinted={props.tagsOf !== null}
            idOf={(field: TrayField) => place(field)}
            onChange={(changes) => {
              edit(entry.id, changes);
            }}
            onOngoing={(isOngoing) => {
              if (isOngoing) edit(entry.id, { isOngoing });
              else
                changeAndFocus(
                  () => {
                    edit(entry.id, { isOngoing });
                  },
                  () => place("end"),
                );
            }}
            onAddHighlight={() => {
              addHighlight(entry);
            }}
            onMove={(by) => {
              move(entry, by);
            }}
            onSort={sort}
            onRemove={() => {
              remove(entry);
            }}
            onTyping={onTyping}
          />
        )}
      </div>
    );
  };

  return (
    <section className="mb-5">
      <h2 className={HEADINGS[template]}>{words[section]}</h2>
      <div ref={list}>{entries.map(show)}</div>
      {entries.length < max ? (
        <button id={placeOf("new", "add")} type="button" onClick={add} className={ADD}>
          <Plus aria-hidden size={16} />
          {t(`section.${section}.add`)}
        </button>
      ) : (
        <p className="px-1 font-ui text-mute">{t(`section.${section}.full`, { max })}</p>
      )}
      <p role="status" className="sr-only">
        {news}
      </p>
    </section>
  );
}
