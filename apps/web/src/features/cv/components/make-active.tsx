"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { Button } from "@/ui/button";
import { useMakeActive } from "./use-make-active";

export function MakeActive({ id, name, done }: { id: string; name: string; done: string }) {
  const t = useTranslations();
  const makeActive = useMakeActive();
  const [isBusy, start] = useTransition();
  return (
    <Button
      size="small"
      aria-disabled={isBusy}
      className="phone:min-h-10"
      onClick={() => {
        if (isBusy) return;
        start(async () => {
          await makeActive(id, { done, failed: t("errors.unexpected") });
          // This button goes away.
          document.getElementById("content")?.focus();
        });
      }}
    >
      {t("cvs.makeActive")}
      <span className="sr-only">: {name}</span>
    </Button>
  );
}
