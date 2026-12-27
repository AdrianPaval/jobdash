"use client";

import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/ui/button";
import { Tooltip } from "@/ui/tooltip";
import { authClient } from "./auth-client";

/** On the rail it looks like a navigation item, and between 768 and 1279px only its icon shows. */
export function SignOutButton({ place }: { place: "rail" | "page" }) {
  const t = useTranslations("shell");
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");

  async function signOut() {
    setState("pending");
    const { error } = await authClient.signOut().catch(() => ({ error: true }));
    if (error) setState("failed");
    else window.location.assign("/sign-in");
  }

  const attributes = { disabled: state === "pending", onClick: () => void signOut() };
  return (
    <div>
      {place === "page" ? (
        <Button {...attributes}>
          <LogOut aria-hidden size={16} />
          {t("signOut")}
        </Button>
      ) : (
        <Tooltip text={t("signOut")} className="xl:hidden">
          <button
            type="button"
            className="-mx-2.5 flex items-center gap-[11px] rounded-control px-2.5 py-[9px] text-row-title font-semibold hover:bg-on-rail/6 max-xl:mx-0 max-xl:p-[11px]"
            {...attributes}
          >
            <LogOut aria-hidden size={18} />
            <span className="max-xl:sr-only">{t("signOut")}</span>
          </button>
        </Tooltip>
      )}
      {state === "failed" && (
        <p role="alert" className="mt-1 max-w-40 font-semibold">
          {t("signOutFailed")}
        </p>
      )}
    </div>
  );
}
