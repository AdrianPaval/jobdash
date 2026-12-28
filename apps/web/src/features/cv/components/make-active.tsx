"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { Button } from "@/ui/button";
import { useToast } from "@/ui/toast";
import { makeCvActive } from "../actions";

export function MakeActive({ id, name, done }: { id: string; name: string; done: string }) {
  const t = useTranslations();
  const router = useRouter();
  const showToast = useToast();
  const [isBusy, start] = useTransition();
  return (
    <Button
      size="small"
      aria-label={t("cvs.makeActiveNamed", { name })}
      aria-disabled={isBusy}
      className="phone:min-h-10"
      onClick={() => {
        if (isBusy) return;
        start(async () => {
          const result = await makeCvActive({ id }).catch(() => null);
          showToast(result?.ok ? done : t(result ? result.message : "errors.unexpected"));
          // This button goes away with the refresh.
          document.getElementById("content")?.focus();
          router.refresh();
        });
      }}
    >
      {t("cvs.makeActive")}
    </Button>
  );
}
