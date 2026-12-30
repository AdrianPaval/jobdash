"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/ui/button";
import { authClient, reasonOfCode, type ErrorReason } from "./auth-client";
import { useScriptRuns } from "./auth-form";

type Props = {
  /** The page it stands on, where GitHub's refusals come back to. */
  from: "/sign-in" | "/sign-up";
  /** What the address says went wrong on the way back. Anyone can write one, so only known ones count. */
  error?: string | string[] | undefined;
};

/** Signs in with GitHub. Only the sign-up page also lets it create an account, with the invite's ticket. */
export function GitHubButton({ from, error }: Props) {
  const t = useTranslations("signIn");
  const ready = useScriptRuns();
  const [pending, setPending] = useState(false);
  const [reason, setReason] = useState<ErrorReason | undefined>(
    error === undefined
      ? undefined
      : from === "/sign-in" && error === "account_not_linked"
        ? "gitHubNotLinked"
        : (reasonOfCode(error) ?? "gitHubFailed"),
  );

  async function go() {
    setPending(true);
    setReason(undefined);
    const { error: refusal } = await authClient.signIn
      .social({
        provider: "github",
        callbackURL: "/jobs",
        errorCallbackURL: from,
        requestSignUp: from === "/sign-up",
      })
      .catch(() => ({ error: { status: 0 } }));
    // When it worked, the browser is on its way to GitHub.
    if (!refusal) return;
    setReason(refusal.status === 429 ? "tooMany" : "gitHubFailed");
    setPending(false);
  }

  return (
    <div className="mt-6 border-t border-line-soft pt-4">
      <p className="mb-3 text-mute">{t("or")}</p>
      {reason && (
        <p role="alert" className="mb-3 font-semibold">
          {t(reason)}
        </p>
      )}
      <Button disabled={pending || !ready} onClick={() => void go()}>
        {t("gitHub")}
      </Button>
    </div>
  );
}
