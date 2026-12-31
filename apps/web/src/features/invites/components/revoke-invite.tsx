"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/ui/button";
import { revokeInvite } from "../actions";

/** Stops an invite that is still open. Once it has, only the message is left. */
export function RevokeInvite({ id, date, isOpen }: { id: string; date: string; isOpen: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const [isRevoking, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      {isOpen && (
        <Button
          size="small"
          aria-disabled={isRevoking}
          aria-label={t("invites.revokeWhich", { date })}
          onClick={() => {
            if (isRevoking) return;
            start(async () => {
              const result = await revokeInvite({ id }).catch(() => null);
              if (result?.ok) router.refresh();
              setMessage(
                result?.ok
                  ? t("invites.revoked")
                  : t(result ? result.message : "errors.unexpected"),
              );
            });
          }}
        >
          {t("invites.revoke")}
        </Button>
      )}
      <p role="status" className="text-meta">
        {message}
      </p>
    </div>
  );
}
