"use client";

import type { MarkSent as Sent } from "@jobdash/core/schemas";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState, useTransition, type Ref } from "react";
import { formatLongDay } from "@/i18n/format-date";
import { Button } from "@/ui/button";
import { Field, SelectField } from "@/ui/field";
import { SECTION_HEADING } from "@/ui/section-heading";
import { useToast } from "@/ui/toast";
import { markSent, undoSent } from "../actions";
import { localDay } from "../calendar";
import { useCapText } from "./saving";

/** A CV to say that it was sent. One that can't be read can't be chosen. */
export type CvChoice = { id: string; name: string; isActive: boolean; isDamaged: boolean };

type Props = {
  /** A saved job, or one of ours that may not be saved yet. */
  target: Sent["target"];
  title: string;
  company: string;
  cvs: CvChoice[];
  size?: "small";
  ref?: Ref<HTMLButtonElement>;
  /** Before the page is read again: the button goes with the row or the state it was in. */
  onSent?: () => void;
  onUndone?: (id: string) => void;
};

/** "Mark as sent": asks for the CV and the day, records both, and offers Undo. */
export function MarkSent({ target, title, company, cvs, size, ref, ...props }: Props) {
  const t = useTranslations("applications");
  const [isOpen, setIsOpen] = useState(false);
  const isSent = useRef(false);
  const aboutId = useId();
  return (
    <Dialog.Root open={isOpen} onOpenChange={setIsOpen}>
      <Dialog.Trigger asChild>
        <Button ref={ref} {...(size && { size })} className="phone:min-h-10">
          <span aria-hidden>{t("markSent")}</span>
          <span className="sr-only">{t("markSentTitled", { title })}</span>
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-scrim" />
        <Dialog.Content
          aria-describedby={aboutId}
          onCloseAutoFocus={(event) => {
            // The button is about to go. Whoever put it there knows where the focus belongs.
            if (isSent.current) event.preventDefault();
          }}
          className="fixed top-1/2 left-1/2 z-20 max-h-[calc(100dvh-28px)] w-[min(460px,calc(100vw-28px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-sheet border border-line bg-sheet p-5"
        >
          <Dialog.Title className={SECTION_HEADING}>{t("markSent")}</Dialog.Title>
          <p id={aboutId} className="mt-1 [overflow-wrap:anywhere] text-meta text-mute">
            {title} · {company}
          </p>
          <SentForm
            target={target}
            cvs={cvs}
            {...props}
            onSent={() => {
              isSent.current = true;
              setIsOpen(false);
              props.onSent?.();
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type FormProps = Pick<Props, "target" | "cvs" | "onUndone"> & { onSent: () => void };

function SentForm({ target, cvs, onSent, onUndone }: FormProps) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const showToast = useToast();
  const capText = useCapText();
  const [isBusy, start] = useTransition();
  const active = cvs.find(({ isActive }) => isActive);
  const others = cvs.filter((one) => one !== active);
  const [cvId, setCvId] = useState(active && !active.isDamaged ? active.id : "");
  const [today] = useState(() => localDay());
  const [sentOn, setSentOn] = useState(today);
  const [dateError, setDateError] = useState("");
  const [error, setError] = useState("");
  const dateField = useRef<HTMLInputElement>(null);

  const undo = async (id: string) => {
    const result = await undoSent({ id }).catch(() => null);
    // The message may outlive the page it came from, and the application's own page is gone now.
    if (result?.ok && window.location.pathname.startsWith(`/applications/${id}`))
      router.push("/apply-next");
    else router.refresh();
    if (!result?.ok) {
      showToast(t(result?.message ?? "errors.unexpected"));
      return;
    }
    showToast(t("applications.backInApplyNext"));
    onUndone?.(id);
  };
  const submit = () => {
    // A year that is still being typed is such as 0002.
    const problem = sentOn < "2000" ? "noDay" : sentOn > localDay() ? "futureDay" : null;
    setDateError(problem ? t(`applications.${problem}`) : "");
    setError("");
    if (problem) {
      dateField.current?.focus();
      return;
    }
    start(async () => {
      const result = await markSent({ target, cvId: cvId || null, sentOn }).catch(() => null);
      if (!result?.ok) {
        const message = result?.message ?? "errors.unexpected";
        setError(message === "errors.cap_reached" ? capText : t(message));
        return;
      }
      const { id } = result.value;
      onSent();
      router.refresh();
      showToast(t("applications.sent"), {
        label: t("applications.undo"),
        run: () => void undo(id),
      });
    });
  };
  const option = ({ id, name, isDamaged }: CvChoice) => (
    <option key={id} value={id} disabled={isDamaged}>
      {isDamaged ? t("applications.needsRepair", { name }) : name}
    </option>
  );
  const why = cvId === active?.id ? `${t("applications.activeCv")}. ` : "";
  return (
    <form
      noValidate
      className="mt-3 flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!isBusy) submit();
      }}
    >
      <SelectField
        label={t("applications.cv")}
        help={cvId ? `${why}${t("applications.frozen")}` : t("applications.noCvHelp")}
        value={cvId}
        onChange={({ target: { value } }) => {
          setCvId(value);
        }}
      >
        {active && <optgroup label={t("applications.suggested")}>{option(active)}</optgroup>}
        {others.length > 0 && (
          <optgroup label={t("applications.otherCvs")}>{others.map(option)}</optgroup>
        )}
        <option value="">{t("applications.noCv")}</option>
      </SelectField>
      <Field
        ref={dateField}
        type="date"
        label={t("applications.dateSent")}
        // A browser in another language may put the month first, so the day is there in words too.
        help={sentOn >= "2000" ? formatLongDay(sentOn, locale) : undefined}
        error={dateError || undefined}
        value={sentOn}
        min="2000-01-01"
        max={today}
        required
        onChange={({ target: { value } }) => {
          setSentOn(value);
          setDateError("");
        }}
      />
      <p role="alert" className="font-semibold empty:hidden">
        {error}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <Dialog.Close asChild>
          <Button className="phone:min-h-10">{t("applications.cancel")}</Button>
        </Dialog.Close>
        <Button type="submit" variant="ink" aria-disabled={isBusy} className="phone:min-h-10">
          {t("applications.markSent")}
        </Button>
      </div>
    </form>
  );
}
