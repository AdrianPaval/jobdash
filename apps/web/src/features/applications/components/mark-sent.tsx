"use client";

import type { MarkSent as Sent } from "@jobdash/core/schemas";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useId, useRef, useState, useTransition, type Ref } from "react";
import { Button } from "@/ui/button";
import { SECTION_HEADING } from "@/ui/section-heading";
import { markSent } from "../actions";
import type { CvChoice } from "./cv-select";
import { useCapText } from "./saving";
import { useSaySent, useSentFields } from "./sent-fields";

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
  const router = useRouter();
  const capText = useCapText();
  const [isBusy, start] = useTransition();
  const { fields, read } = useSentFields(cvs);
  const saySent = useSaySent(onUndone);
  const [error, setError] = useState("");

  const submit = () => {
    setError("");
    const sent = read();
    if (!sent) return;
    start(async () => {
      const result = await markSent({ target, ...sent }).catch(() => null);
      if (!result?.ok) {
        const message = result?.message ?? "errors.unexpected";
        setError(message === "errors.cap_reached" ? capText : t(message));
        return;
      }
      onSent();
      router.refresh();
      saySent(result.value.id);
    });
  };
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
      {fields}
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
