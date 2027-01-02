"use client";

import type { Move, SentStatus } from "@jobdash/core";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useTransition } from "react";
import { Button } from "@/ui/button";
import { useToast } from "@/ui/toast";
import { moveOn, undoMove } from "../actions";
import { localDay } from "../calendar";

/** Every other state, the likely one first (ADR 0029). Any of them is allowed. */
const NEXT: Record<SentStatus, SentStatus[]> = {
  applied: ["interviewing", "rejected", "offer", "withdrawn"],
  interviewing: ["offer", "rejected", "withdrawn", "applied"],
  offer: ["withdrawn", "interviewing", "rejected", "applied"],
  rejected: ["interviewing", "offer", "applied", "withdrawn"],
  withdrawn: ["interviewing", "offer", "applied", "rejected"],
};

/** "What happened next?": one press records the move as of today, with Undo. */
export function WhatNext({ id, history }: { id: string; history: Move[] }) {
  const t = useTranslations();
  const router = useRouter();
  const showToast = useToast();
  const [isBusy, start] = useTransition();
  const likely = useRef<HTMLButtonElement>(null);
  /** The button that was pressed goes, and so does the message with Undo. */
  const focusNext = useRef(false);
  useEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    likely.current?.focus();
  }, [history.length]);
  const last = history.at(-1);
  if (!last) return null;

  const undo = async (move: Parameters<typeof undoMove>[0]) => {
    focusNext.current = true;
    const result = await undoMove(move).catch(() => null);
    router.refresh();
    showToast(t(result?.ok ? "applications.undone" : (result?.message ?? "errors.unexpected")));
  };
  const moveTo = (to: SentStatus) => {
    if (isBusy) return;
    start(async () => {
      const today = localDay();
      // The last move may have been noted further east, where it was tomorrow already.
      const on = today < last.on ? last.on : today;
      const result = await moveOn({ id, seen: history, to, on }).catch(() => null);
      router.refresh();
      if (!result?.ok) {
        showToast(t(result?.message ?? "errors.unexpected"));
        return;
      }
      focusNext.current = true;
      const { value } = result;
      showToast(t("applications.movedTo", { state: t(`applications.status.${to}`) }), {
        label: t("applications.undo"),
        run: () => void undo({ id, ...value }),
      });
    });
  };
  return (
    <div className="mt-3.5 border-t border-line-soft pt-3">
      <h3 id="what-next" className="mb-1.5 text-label font-bold text-mute">
        {t("applications.whatNext")}
      </h3>
      <div role="group" aria-labelledby="what-next" className="flex flex-wrap gap-1.5">
        {NEXT[last.status].map((to, index) => (
          <Button
            key={to}
            ref={index === 0 ? likely : undefined}
            size="small"
            variant={index === 0 ? "secondary" : "ghost"}
            aria-disabled={isBusy}
            onClick={() => {
              moveTo(to);
            }}
            className="phone:min-h-10"
          >
            {t(`applications.status.${to}`)}
          </Button>
        ))}
      </div>
    </div>
  );
}
