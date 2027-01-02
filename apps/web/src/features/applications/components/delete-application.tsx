"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/ui/button";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import { useToast } from "@/ui/toast";
import { deleteApplication } from "../actions";

type Props = {
  id: string;
  /** Whether a copy of a CV goes too. */
  hasCv: boolean;
  /** The list that it is in. */
  list: string;
};

/** Always asks: nothing brings it back. */
export function DeleteApplication({ id, hasCv, list }: Props) {
  const t = useTranslations();
  const router = useRouter();
  const showToast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isBusy, start] = useTransition();
  const remove = () => {
    if (isBusy) return;
    setIsOpen(false);
    start(async () => {
      const result = await deleteApplication({ id }).catch(() => null);
      if (!result?.ok) {
        showToast(t(result?.message ?? "errors.unexpected"));
        return;
      }
      showToast(t("applications.deleted"));
      router.push(list);
    });
  };
  return (
    <ConfirmDialog
      trigger={
        <Button size="small" variant="ghost" aria-disabled={isBusy} className="phone:min-h-10">
          <Trash2 aria-hidden size={16} />
          {t("applications.delete")}
        </Button>
      }
      title={t("applications.deleteTitle")}
      text={t(hasCv ? "applications.deleteText" : "applications.deleteTextNoCv")}
      cancel={t("applications.cancel")}
      confirm={t("applications.delete")}
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      onConfirm={remove}
    />
  );
}
