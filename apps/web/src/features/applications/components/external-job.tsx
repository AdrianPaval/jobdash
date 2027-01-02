"use client";

import type { ExternalJob } from "@jobdash/core/schemas";
import * as Dialog from "@radix-ui/react-dialog";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition, type ReactNode, type RefObject } from "react";
import { readUrl } from "@/features/cv/entries";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { SECTION_HEADING } from "@/ui/section-heading";
import { useToast } from "@/ui/toast";
import { addExternal, updateExternal } from "../actions";
import type { CvChoice } from "./cv-select";
import { useCapText } from "./saving";
import { useSaySent, useSentFields } from "./sent-fields";

/** How long each of a job's fields may be. They are core's. */
export type JobLimits = Record<keyof ExternalJob, number>;

type AddProps = {
  limits: JobLimits;
  /** To add it as sent, with one of these. Left out, it goes to Apply next. */
  cvs?: CvChoice[];
  /** What gets the focus when the button goes, as on a page that was empty. */
  returnToId?: string;
};

/** "Add a job by hand": one that the user found somewhere else. */
export function AddJob({ limits, cvs, returnToId }: AddProps) {
  const t = useTranslations("applications");
  const [isOpen, setIsOpen] = useState(false);
  const isAdded = useRef(false);
  const close = () => {
    isAdded.current = true;
    setIsOpen(false);
  };
  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(open) => {
        isAdded.current = false;
        setIsOpen(open);
      }}
    >
      <Dialog.Trigger asChild>
        <Button className="phone:min-h-10 phone:whitespace-normal">
          <Plus aria-hidden size={16} className="flex-none" />
          {t("addJob")}
        </Button>
      </Dialog.Trigger>
      <Window
        title={t("addJob")}
        text={t(cvs ? "addSentHelp" : "addSavedHelp")}
        onCloseAutoFocus={(event) => {
          if (!isAdded.current || !returnToId) return;
          event.preventDefault();
          document.getElementById(returnToId)?.focus();
        }}
      >
        {cvs ? (
          <AddSentForm limits={limits} cvs={cvs} onDone={close} />
        ) : (
          <AddSavedForm limits={limits} onDone={close} />
        )}
      </Window>
    </Dialog.Root>
  );
}

type Done = { limits: JobLimits; onDone: () => void };

function AddSavedForm({ limits, onDone }: Done) {
  const t = useTranslations();
  const router = useRouter();
  const showToast = useToast();
  const job = useJobFields(limits);
  const { error, isBusy, send } = useSending();
  const submit = () => {
    const described = job.read();
    if (!described) return;
    send(
      () => addExternal({ ...described, sent: null }),
      () => {
        onDone();
        router.refresh();
        showToast(t("applications.added"));
      },
    );
  };
  return (
    <Form error={error} isBusy={isBusy} confirm={t("applications.add")} onSubmit={submit}>
      {job.fields}
    </Form>
  );
}

function AddSentForm({ limits, cvs, onDone }: Done & { cvs: CvChoice[] }) {
  const t = useTranslations("applications");
  const router = useRouter();
  const saySent = useSaySent();
  const job = useJobFields(limits);
  const how = useSentFields(cvs);
  const { error, isBusy, send } = useSending();
  const submit = () => {
    // Both say what is wrong. The focus ends on the first field, so that one is read last.
    const sent = how.read();
    const described = job.read();
    if (!sent || !described) return;
    send(
      () => addExternal({ ...described, sent }),
      (id) => {
        onDone();
        // It isn't among the finished ones.
        if (window.location.search.includes("finished")) router.push("/applications");
        else router.refresh();
        saySent(id);
      },
    );
  };
  return (
    <Form error={error} isBusy={isBusy} confirm={t("addSent")} onSubmit={submit}>
      {job.fields}
      {how.fields}
    </Form>
  );
}

type EditProps = {
  id: string;
  external: ExternalJob;
  limits: JobLimits;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Gets the focus back. */
  returnTo: RefObject<HTMLElement | null>;
};

/** "Edit details" of a job that isn't one of ours. */
export function EditJob({ id, external, limits, isOpen, onOpenChange, returnTo }: EditProps) {
  const t = useTranslations("applications");
  return (
    <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
      <Window
        title={t("editDetails")}
        text={t("externalWhy")}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnTo.current?.focus();
        }}
      >
        <EditForm
          {...{ id, external, limits }}
          onDone={() => {
            onOpenChange(false);
          }}
        />
      </Window>
    </Dialog.Root>
  );
}

/** The button for it, on the job's own page. */
export function EditJobHere(props: Pick<EditProps, "id" | "external" | "limits">) {
  const t = useTranslations("applications");
  const [isOpen, setIsOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        ref={button}
        size="small"
        className="phone:min-h-10"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {t("editDetails")}
      </Button>
      <EditJob {...props} isOpen={isOpen} onOpenChange={setIsOpen} returnTo={button} />
    </>
  );
}

function EditForm({ id, external, limits, onDone }: Done & Pick<EditProps, "id" | "external">) {
  const t = useTranslations("applications");
  const router = useRouter();
  const showToast = useToast();
  const job = useJobFields(limits, external);
  const { error, isBusy, send } = useSending();
  const submit = () => {
    const described = job.read();
    if (!described) return;
    send(
      () => updateExternal({ id, ...described }),
      () => {
        onDone();
        router.refresh();
        showToast(t("detailsSaved"));
      },
    );
  };
  return (
    <Form error={error} isBusy={isBusy} confirm={t("save")} onSubmit={submit}>
      {job.fields}
    </Form>
  );
}

const EMPTY: ExternalJob = { title: "", company: "", url: null };

/** The job's title, company and link. `read` gives them, or null once it has said what is wrong. */
function useJobFields(limits: JobLimits, job = EMPTY) {
  const t = useTranslations("applications");
  const [values, setValues] = useState({ ...job, url: job.url ?? "" });
  const [errors, setErrors] = useState<Partial<Record<keyof ExternalJob, string>>>({});
  const title = useRef<HTMLInputElement>(null);
  const company = useRef<HTMLInputElement>(null);
  const url = useRef<HTMLInputElement>(null);
  const read = (): ExternalJob | null => {
    const link = readUrl(values.url, limits.url);
    const described = { title: values.title.trim(), company: values.company.trim() };
    setErrors({
      ...(!described.title && { title: t("noTitle") }),
      ...(!described.company && { company: t("noCompany") }),
      ...(link === undefined && { url: t("badLink") }),
    });
    if (described.title && described.company && link !== undefined)
      return { ...described, url: link };
    (!described.title ? title : !described.company ? company : url).current?.focus();
    return null;
  };
  const fieldOf = (name: keyof ExternalJob) => ({
    value: values[name],
    error: errors[name],
    maxLength: limits[name],
    autoComplete: "off",
    onChange: ({ target }: { target: HTMLInputElement }) => {
      setValues((before) => ({ ...before, [name]: target.value }));
      setErrors((before) => ({ ...before, [name]: undefined }));
    },
  });
  const fields = (
    <>
      <Field ref={title} label={t("jobTitle")} required {...fieldOf("title")} />
      <Field ref={company} label={t("company")} required {...fieldOf("company")} />
      <Field ref={url} label={t("jobLink")} inputMode="url" {...fieldOf("url")} />
    </>
  );
  return { fields, read };
}

/** Sends a form once at a time, and keeps what the server refuses. */
function useSending() {
  const t = useTranslations();
  const capText = useCapText();
  const [isBusy, start] = useTransition();
  const [error, setError] = useState("");
  const send = (
    call: () => ReturnType<typeof addExternal> | ReturnType<typeof updateExternal>,
    onDone: (id: string) => void,
  ) => {
    setError("");
    start(async () => {
      const result = await call().catch(() => null);
      if (result?.ok) {
        onDone(result.value?.id ?? "");
        return;
      }
      const message = result?.message ?? "errors.unexpected";
      setError(message === "errors.cap_reached" ? capText : t(message));
    });
  };
  return { error, isBusy, send };
}

type WindowProps = {
  title: string;
  text: string;
  onCloseAutoFocus: (event: Event) => void;
  children: ReactNode;
};

const Window = ({ title, text, onCloseAutoFocus, children }: WindowProps) => (
  <Dialog.Portal>
    <Dialog.Overlay className="fixed inset-0 z-20 bg-scrim" />
    <Dialog.Content
      onCloseAutoFocus={onCloseAutoFocus}
      className="fixed top-1/2 left-1/2 z-20 max-h-[calc(100dvh-28px)] w-[min(460px,calc(100vw-28px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-sheet border border-line bg-sheet p-5"
    >
      <Dialog.Title className={SECTION_HEADING}>{title}</Dialog.Title>
      <Dialog.Description className="mt-1 text-meta text-mute">{text}</Dialog.Description>
      {children}
    </Dialog.Content>
  </Dialog.Portal>
);

type FormProps = {
  error: string;
  isBusy: boolean;
  confirm: string;
  onSubmit: () => void;
  children: ReactNode;
};

function Form({ error, isBusy, confirm, onSubmit, children }: FormProps) {
  const t = useTranslations("applications");
  return (
    <form
      noValidate
      className="mt-3 flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!isBusy) onSubmit();
      }}
    >
      {children}
      <p role="alert" className="font-semibold empty:hidden">
        {error}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <Dialog.Close asChild>
          <Button className="phone:min-h-10">{t("cancel")}</Button>
        </Dialog.Close>
        <Button type="submit" variant="ink" aria-disabled={isBusy} className="phone:min-h-10">
          {confirm}
        </Button>
      </div>
    </form>
  );
}
