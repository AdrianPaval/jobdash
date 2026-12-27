"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/ui/button";
import { startRun } from "../actions";

/** The owner's button for a run outside the daily one. */
export function StartRun() {
  const t = useTranslations();
  const [isStarting, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <section className="max-w-[720px] rounded-sheet border border-line bg-sheet px-5 py-5 md:px-[26px]">
      <h2 className="mb-1 font-display text-[17px] leading-[1.2] font-bold">{t("ingest.title")}</h2>
      <p className="mb-3.5 max-w-[65ch] text-pretty text-mute">{t("ingest.about")}</p>
      <Button
        aria-disabled={isStarting}
        onClick={() => {
          if (isStarting) return;
          setMessage("");
          start(async () => {
            const result = await startRun(undefined).catch(() => null);
            setMessage(
              result?.ok ? t("ingest.started") : t(result ? result.message : "errors.unexpected"),
            );
          });
        }}
      >
        {t("ingest.start")}
      </Button>
      <p role="status" className="mt-2.5 text-meta empty:hidden">
        {message}
      </p>
    </section>
  );
}
