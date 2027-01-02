"use client";

import type { Move } from "@jobdash/core";
import * as Dialog from "@radix-ui/react-dialog";
import { Pencil, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState, useTransition } from "react";
import { formatCalendarDay, formatLongDay } from "@/i18n/format-date";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { SECTION_HEADING } from "@/ui/section-heading";
import { useToast } from "@/ui/toast";
import { editHistory } from "../actions";
import { findDayProblem, localDay, type DayProblem } from "../calendar";
import { NotSent } from "./not-sent";

type Props = {
  id: string;
  title: string;
  company: string;
  history: Move[];
  /** Gets the focus when "Not sent after all" takes this dialog and its button away. */
  titleId: string;
};

/** "Edit history": corrects days and takes away the latest moves. Nothing changes until Save. */
export function EditHistory({ id, title, company, history, titleId }: Props) {
  const t = useTranslations("applications");
  const [isOpen, setIsOpen] = useState(false);
  const aboutId = useId();
  const isBackInList = useRef(false);
  return (
    <Dialog.Root open={isOpen} onOpenChange={setIsOpen}>
      <Dialog.Trigger asChild>
        <Button size="small" variant="ghost" className="phone:min-h-10">
          <Pencil aria-hidden size={16} />
          {t("editHistory")}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-scrim" />
        <Dialog.Content
          aria-describedby={aboutId}
          onCloseAutoFocus={(event) => {
            if (!isBackInList.current) return;
            event.preventDefault();
            document.getElementById(titleId)?.focus();
          }}
          className="fixed top-1/2 left-1/2 z-20 max-h-[calc(100dvh-28px)] w-[min(460px,calc(100vw-28px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-sheet border border-line bg-sheet p-5"
        >
          <Dialog.Title className={SECTION_HEADING}>{t("editHistory")}</Dialog.Title>
          <p id={aboutId} className="mt-1 [overflow-wrap:anywhere] text-meta text-mute">
            {title} · {company}
          </p>
          <HistoryForm
            id={id}
            history={history}
            onClose={() => {
              setIsOpen(false);
            }}
            onNotSent={() => {
              isBackInList.current = true;
              setIsOpen(false);
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type FormProps = Pick<Props, "id" | "history"> & { onClose: () => void; onNotSent: () => void };

function HistoryForm({ id, history, onClose, onNotSent }: FormProps) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const showToast = useToast();
  const [isBusy, start] = useTransition();
  /** As it was when the dialog opened, also if the page is read again behind it. */
  const [seen] = useState(history);
  const [days, setDays] = useState(() => history.map(({ on }) => on));
  const [problem, setProblem] = useState<DayProblem | null>(null);
  const [error, setError] = useState("");
  const fields = useRef<(HTMLInputElement | null)[]>([]);
  const dropped = seen.length - days.length;
  const last = seen[days.length - 1];

  const describe = (found: DayProblem) =>
    "than" in found
      ? t(`applications.${found.is}`, { date: formatCalendarDay(found.than, locale) })
      : t(`applications.${found.is}`);
  const submit = () => {
    const before = seen.map(({ on }) => on);
    const found = findDayProblem(days, before, localDay());
    setProblem(found);
    setError("");
    if (found) {
      fields.current[found.index]?.focus();
      return;
    }
    start(async () => {
      const result = await editHistory({ id, seen, days }).catch(() => null);
      if (!result || (!result.ok && result.message !== "errors.changed")) {
        setError(t(result?.message ?? "errors.unexpected"));
        return;
      }
      // When it has changed elsewhere, the page shows how it stands now.
      onClose();
      router.refresh();
      showToast(t(result.ok ? "applications.historySaved" : result.message));
    });
  };
  return (
    <form
      noValidate
      className="mt-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isBusy) submit();
      }}
    >
      <ol className="flex flex-col gap-3">
        {days.map((day, index) => (
          <li key={index}>
            <Field
              ref={(field) => {
                fields.current[index] = field;
              }}
              type="date"
              label={t(`applications.status.${seen[index]?.status ?? "applied"}`)}
              help={day >= "2000" ? formatLongDay(day, locale) : undefined}
              error={problem?.index === index ? describe(problem) : undefined}
              value={day}
              min="2000-01-01"
              required
              onChange={({ target: { value } }) => {
                setDays(days.with(index, value));
                setProblem(null);
              }}
            />
          </li>
        ))}
      </ol>
      <div className="mt-3">
        {seen.length === 1 ? (
          <NotSent id={id} onDone={onNotSent} />
        ) : (
          days.length > 1 &&
          last && (
            <Button
              size="small"
              variant="ghost"
              onClick={() => {
                setDays(days.slice(0, -1));
                setProblem(null);
              }}
              className="phone:min-h-10"
            >
              <X aria-hidden size={16} />
              {t("applications.removeLast", { state: t(`applications.status.${last.status}`) })}
            </Button>
          )
        )}
      </div>
      <p role="status" className="mt-2 text-meta text-mute empty:hidden">
        {dropped > 0 && t("applications.willRemove", { count: dropped })}
      </p>
      <p role="alert" className="mt-2 font-semibold empty:hidden">
        {error}
      </p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Dialog.Close asChild>
          <Button className="phone:min-h-10">{t("applications.cancel")}</Button>
        </Dialog.Close>
        <Button type="submit" variant="ink" aria-disabled={isBusy} className="phone:min-h-10">
          {t("applications.save")}
        </Button>
      </div>
    </form>
  );
}
