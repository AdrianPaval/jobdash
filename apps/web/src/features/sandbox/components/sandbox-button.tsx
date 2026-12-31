"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/ui/button";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import { useToast } from "@/ui/toast";
import { dismissWelcome, loadDemoData, resetSandbox } from "../actions";

/** Runs one of the sandbox's actions, says how it went and shows the page again. */
function useSandboxAction() {
  const t = useTranslations();
  const router = useRouter();
  const showToast = useToast();
  const [isBusy, start] = useTransition();
  const run = (action: typeof loadDemoData, { done }: { done?: string } = {}) => {
    if (isBusy) return;
    start(async () => {
      const result = await action(undefined).catch(() => null);
      if (!result?.ok) {
        showToast(t(result ? result.message : "errors.unexpected"));
        return;
      }
      if (done) showToast(done);
      // The button may go away with what it was for.
      document.getElementById("content")?.focus();
      router.refresh();
    });
  };
  return { isBusy, run };
}

export function DismissWelcome() {
  const t = useTranslations("sandbox");
  const { isBusy, run } = useSandboxAction();
  return (
    <Button
      size="small"
      className="phone:min-h-10"
      aria-disabled={isBusy}
      onClick={() => {
        run(dismissWelcome);
      }}
    >
      {t("dismiss")}
    </Button>
  );
}

export function LoadDemoData() {
  const t = useTranslations("sandbox");
  const { isBusy, run } = useSandboxAction();
  return (
    <Button
      variant="ink"
      aria-disabled={isBusy}
      onClick={() => {
        run(loadDemoData, { done: t("loaded") });
      }}
    >
      {t("load")}
    </Button>
  );
}

export function ResetSandbox() {
  const t = useTranslations("sandbox");
  const { isBusy, run } = useSandboxAction();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <ConfirmDialog
      trigger={<Button aria-disabled={isBusy}>{t("reset")}</Button>}
      title={t("resetTitle")}
      text={t("resetText")}
      cancel={t("cancel")}
      confirm={t("resetConfirm")}
      isOpen={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open && !isBusy);
      }}
      onConfirm={() => {
        setIsOpen(false);
        run(resetSandbox, { done: t("loaded") });
      }}
    />
  );
}
