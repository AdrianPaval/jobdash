"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Button } from "@/ui/button";
import { SECTION_HEADING } from "@/ui/section-heading";
import { useToast } from "@/ui/toast";
import { changeSentCv } from "../actions";
import { CvSelect, suggestCv, type CvChoice } from "./cv-select";

type Props = {
  id: string;
  title: string;
  company: string;
  cvs: CvChoice[];
  /** What is recorded now: null for no CV. Its `cvId` is null once that CV was deleted. */
  recorded: { cvId: string | null } | null;
};

/** Records another CV as the one that was sent. The copy from before is gone then, so there is no Undo. */
export function ChangeCv({ id, title, company, cvs, recorded }: Props) {
  const t = useTranslations("applications");
  const [isOpen, setIsOpen] = useState(false);
  const aboutId = useId();
  return (
    <Dialog.Root open={isOpen} onOpenChange={setIsOpen}>
      <Dialog.Trigger asChild>
        <Button size="small" variant={recorded ? "ghost" : "secondary"} className="phone:min-h-10">
          {t(recorded ? "changeCv" : "recordCv")}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-scrim" />
        <Dialog.Content
          aria-describedby={aboutId}
          className="fixed top-1/2 left-1/2 z-20 max-h-[calc(100dvh-28px)] w-[min(460px,calc(100vw-28px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-sheet border border-line bg-sheet p-5"
        >
          <Dialog.Title className={SECTION_HEADING}>
            {t(recorded ? "changeCv" : "recordCv")}
          </Dialog.Title>
          <p id={aboutId} className="mt-1 [overflow-wrap:anywhere] text-meta text-mute">
            {title} · {company}
          </p>
          <ChangeForm
            {...{ id, cvs, recorded }}
            onClose={() => {
              setIsOpen(false);
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type FormProps = Pick<Props, "id" | "cvs" | "recorded"> & { onClose: () => void };

function ChangeForm({ id, cvs, recorded, onClose }: FormProps) {
  const t = useTranslations();
  const router = useRouter();
  const showToast = useToast();
  const [isBusy, start] = useTransition();
  const [cvId, setCvId] = useState(
    () => cvs.find((one) => one.id === recorded?.cvId && !one.isDamaged)?.id ?? suggestCv(cvs),
  );
  const [error, setError] = useState("");
  const submit = () => {
    setError("");
    start(async () => {
      const result = await changeSentCv({ id, cvId: cvId || null }).catch(() => null);
      if (!result?.ok) {
        setError(t(result?.message ?? "errors.unexpected"));
        return;
      }
      onClose();
      router.refresh();
      showToast(t("applications.cvChanged"));
    });
  };
  return (
    <form
      noValidate
      className="mt-3 flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isBusy) submit();
      }}
    >
      <CvSelect cvs={cvs} value={cvId} onChange={setCvId} />
      {recorded && <p>{t("applications.replaces")}</p>}
      <p role="alert" className="font-semibold empty:hidden">
        {error}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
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
