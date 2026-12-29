"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import { useToast } from "@/ui/toast";
import { deleteCv } from "../actions";

export function DeleteCv({ id, name }: { id: string; name: string }) {
  const t = useTranslations();
  const router = useRouter();
  const showToast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isBusy, start] = useTransition();
  const isDeleted = useRef(false);

  // The row goes away, and the focus was on its button.
  useEffect(
    () => () => {
      if (isDeleted.current) document.getElementById("content")?.focus();
    },
    [],
  );

  const confirm = () => {
    if (isBusy) return;
    start(async () => {
      const result = await deleteCv({ id }).catch(() => null);
      setIsOpen(false);
      if (!result?.ok) {
        showToast(t(result ? result.message : "errors.unexpected"));
        return;
      }
      isDeleted.current = true;
      const { newActive } = result.value;
      showToast(
        newActive === null
          ? t("cvs.deleted", { name })
          : t("cvs.deletedNewActive", { name, active: newActive }),
      );
      router.refresh();
    });
  };
  return (
    <ConfirmDialog
      trigger={
        <button
          type="button"
          className="grid size-8 flex-none place-items-center rounded-control text-mute hover:bg-hover hover:text-ink phone:size-10"
        >
          <Trash2 aria-hidden size={16} />
          <span className="sr-only">{t("cvs.delete", { name })}</span>
        </button>
      }
      title={t("cvs.deleteTitle")}
      text={t("cvs.deleteText", { name })}
      cancel={t("cvs.cancel")}
      confirm={t("cvs.deleteConfirm")}
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      onConfirm={confirm}
    />
  );
}
