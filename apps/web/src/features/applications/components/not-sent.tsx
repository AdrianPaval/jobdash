"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { Button } from "@/ui/button";
import { useToast } from "@/ui/toast";
import { undoSent } from "../actions";

/** "Not sent after all": puts the job back in Apply next. The copy of the CV is gone by then, so no Undo. */
export function NotSent({ id, onDone }: { id: string; onDone: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const showToast = useToast();
  const [isBusy, start] = useTransition();
  const undo = () => {
    if (isBusy) return;
    start(async () => {
      const result = await undoSent({ id }).catch(() => null);
      if (!result?.ok) {
        showToast(t(result?.message ?? "errors.unexpected"));
        router.refresh();
        return;
      }
      showToast(t("applications.backInApplyNext"));
      onDone();
      router.refresh();
    });
  };
  return (
    <Button size="small" aria-disabled={isBusy} onClick={undo} className="phone:min-h-10">
      {t("applications.notSent")}
    </Button>
  );
}
