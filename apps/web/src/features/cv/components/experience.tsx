import type { CvLimits } from "@jobdash/core";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useId, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { useToast } from "@/ui/toast";
import {
  fieldOf,
  moveJob,
  newId,
  newJob,
  printDates,
  problemOf,
  sortByDate,
  withDates,
  type Job,
} from "../jobs";
import { EntryTray, type DateField } from "./entry-tray";
import { HEADING, type LetterWords } from "./letter-page";
import { PaperField } from "./paper-field";

type Props = {
  jobs: Job[];
  /** Changes the jobs as they are now, and saves them. */
  change: (update: (jobs: Job[]) => Job[]) => void;
  language: "en" | "it";
  words: LetterWords;
  limits: CvLimits["job"];
  /** While a date is typed, nothing is wrong with it yet. */
  onDateFocus: (isTyping: boolean) => void;
};

const ADD =
  "flex min-h-8 w-full items-center justify-center gap-1.5 rounded-control border border-dashed border-mute px-2 py-1 font-ui font-semibold text-mute hover:bg-hover hover:text-ink";

/** The jobs on the page. The one that is worked on has a tray under it, with what isn't typed on paper. */
export function Experience({ jobs, change, language, words, limits, onDateFocus }: Props) {
  const t = useTranslations("cvs");
  const showToast = useToast();
  const id = useId();
  const [selected, setSelected] = useState<string | null>(null);
  const [news, setNews] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const place = (job: string, part: string) => `${id}-${job}-${part}`;
  const titleOf = ({ role, organisation }: Job) =>
    [role.trim(), organisation.trim()].filter(Boolean).join(" · ") || t("job.untitled");

  /** Makes a change, and moves the focus to what is there after it. */
  const changeAndFocus = (makeChange: () => void, target: () => string) => {
    flushSync(makeChange);
    document.getElementById(target())?.focus();
  };

  // A tray that closes moves what is under it. So a press only selects once the button is up again,
  // or it would end beside what it started on.
  const isPressed = useRef(false);
  const selectFocused = useEffectEvent(() => {
    const entry = document.activeElement?.closest<HTMLElement>("[data-job]");
    if (entry && list.current?.contains(entry)) setSelected(entry.dataset.job ?? null);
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

  const edit = (job: string, changes: Partial<Job>) => {
    change((all) => all.map((one) => (one.id === job ? withDates({ ...one, ...changes }) : one)));
  };
  const add = () => {
    const job = newJob();
    changeAndFocus(
      () => {
        change((all) => [...all, job]);
        setSelected(job.id);
      },
      () => place(job.id, "role"),
    );
  };
  const move = (job: Job, by: -1 | 1) => {
    const moved = moveJob(jobs, job.id, by);
    if (moved === jobs) return;
    const { activeElement } = document;
    flushSync(() => {
      change((all) => moveJob(all, job.id, by));
      setNews(
        t("job.moved", {
          position: moved.findIndex((one) => one.id === job.id) + 1,
          count: moved.length,
        }),
      );
    });
    // It moved with its job, which may have taken the focus away.
    if (activeElement instanceof HTMLElement) activeElement.focus();
  };
  const sort = () => {
    const { activeElement } = document;
    flushSync(() => {
      change(sortByDate);
      setNews(t("job.sorted"));
    });
    if (activeElement instanceof HTMLElement) activeElement.focus();
  };
  const remove = (job: Job) => {
    const index = jobs.findIndex((one) => one.id === job.id);
    const next = jobs[index + 1] ?? jobs[index - 1];
    changeAndFocus(
      () => {
        change((all) => all.filter((one) => one.id !== job.id));
        setSelected(next?.id ?? null);
      },
      () => (next ? place(next.id, "role") : place("new", "add")),
    );
    showToast(t("job.removed", { job: titleOf(job) }), {
      label: t("job.undo"),
      run: () => {
        changeAndFocus(
          () => {
            change((all) =>
              all.some((one) => one.id === job.id) ? all : all.toSpliced(index, 0, job),
            );
            setSelected(job.id);
          },
          () => place(job.id, "role"),
        );
      },
    });
  };

  const addHighlight = (job: Job, after = job.highlights.length) => {
    if (job.highlights.length >= limits.highlights) return;
    const key = newId();
    changeAndFocus(
      () => {
        edit(job.id, { highlights: job.highlights.toSpliced(after, 0, { key, text: "" }) });
      },
      () => place(job.id, key),
    );
  };
  const onHighlightKey = (job: Job, index: number, event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") addHighlight(job, index + 1);
    if (event.key !== "Backspace" || job.highlights[index]?.text !== "") return;
    event.preventDefault();
    const next = job.highlights[index - 1] ?? job.highlights[index + 1];
    changeAndFocus(
      () => {
        edit(job.id, { highlights: job.highlights.toSpliced(index, 1) });
      },
      () => place(job.id, next?.key ?? "description"),
    );
  };

  const entry = (job: Job, index: number) => {
    const isSelected = job.id === selected;
    const problem = problemOf(job);
    const dates = printDates(job.dates, language, words.present);
    const text = (name: "role" | "organisation" | "description", className: string) => (
      <PaperField
        id={place(job.id, name)}
        label={t(`job.${name}`)}
        value={job[name]}
        max={limits[name]}
        isLong={name === "description"}
        onChange={(value) => {
          edit(job.id, { [name]: value });
        }}
        className={className}
      />
    );
    return (
      <div
        key={job.id}
        data-job={job.id}
        role="group"
        aria-label={titleOf(job)}
        aria-current={isSelected ? "true" : undefined}
        onFocus={() => {
          if (!isPressed.current) setSelected(job.id);
        }}
        onClick={() => {
          setSelected(job.id);
        }}
        onKeyDown={(event) => {
          if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
          event.preventDefault();
          move(job, event.key === "ArrowUp" ? -1 : 1);
        }}
        className={`mb-2 rounded-control border ${isSelected ? "border-ink bg-[#fafbfe]" : "border-transparent hover:border-line-soft"}`}
      >
        <div className="flex flex-wrap items-start pt-1">
          {text("role", "font-bold")}
          <span aria-hidden className="py-0.5">
            ·
          </span>
          {text("organisation", "")}
          <button
            type="button"
            aria-label={t("job.datesOf", { dates: dates || t("job.noDates") })}
            onClick={() => {
              changeAndFocus(
                () => {
                  setSelected(job.id);
                },
                () => place(job.id, "start"),
              );
            }}
            className={`mr-0.5 ml-auto min-h-6 rounded-hair border border-dashed px-1 hover:border-mute ${problem ? "border-ink" : isSelected ? "border-mute" : "border-transparent"} ${dates ? "" : "text-mute"}`}
          >
            {dates || t("job.dates")}
          </button>
        </div>
        {job.location.trim() && (
          <p className="px-1 text-[13px] [overflow-wrap:anywhere] text-mute">{job.location}</p>
        )}
        {(isSelected || job.description) && text("description", "!block")}
        {job.highlights.length > 0 && (
          <ul className="list-disc pl-5">
            {job.highlights.map(({ key, text: written }, position) => (
              <li key={key}>
                <PaperField
                  id={place(job.id, key)}
                  label={t("job.highlight", { number: position + 1 })}
                  value={written}
                  max={limits.highlight}
                  onChange={(value) => {
                    edit(job.id, {
                      highlights: job.highlights.map((one) =>
                        one.key === key ? { key, text: value } : one,
                      ),
                    });
                  }}
                  onKeyDown={(event) => {
                    onHighlightKey(job, position, event);
                  }}
                  className="!block"
                />
              </li>
            ))}
          </ul>
        )}
        {isSelected && (
          <EntryTray
            job={job}
            title={titleOf(job)}
            index={index}
            count={jobs.length}
            problem={problem}
            limits={limits}
            idOf={(field: DateField) => place(job.id, field)}
            onChange={(changes) => {
              edit(job.id, changes);
            }}
            onOngoing={(isOngoing) => {
              if (isOngoing) edit(job.id, { isOngoing });
              else
                changeAndFocus(
                  () => {
                    edit(job.id, { isOngoing });
                  },
                  () => place(job.id, "end"),
                );
            }}
            onAddHighlight={() => {
              addHighlight(job);
            }}
            onMove={(by) => {
              move(job, by);
            }}
            onSort={sort}
            onRemove={() => {
              remove(job);
            }}
            onDateFocus={onDateFocus}
          />
        )}
      </div>
    );
  };

  return (
    <section className="mb-5">
      <h2 className={HEADING}>{words.experience}</h2>
      <div ref={list}>{jobs.map(entry)}</div>
      {jobs.length < limits.jobs ? (
        <button id={place("new", "add")} type="button" onClick={add} className={ADD}>
          <Plus aria-hidden size={16} />
          {t("job.add")}
        </button>
      ) : (
        <p className="px-1 font-ui text-mute">{t("job.full", { max: limits.jobs })}</p>
      )}
      <p role="status" className="sr-only">
        {news}
      </p>
    </section>
  );
}

export const isWaiting = (job: Job) => fieldOf(problemOf(job)) !== null;
