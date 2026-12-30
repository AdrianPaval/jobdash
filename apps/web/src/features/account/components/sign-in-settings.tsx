"use client";

import type { SignInMethods } from "@jobdash/core";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition, type ReactNode } from "react";
import {
  authClient,
  errorReason,
  reasonOfCode,
  type ErrorReason,
} from "@/features/sign-in/components/auth-client";
import { AuthForm, field } from "@/features/sign-in/components/auth-form";
import { NewPasswordField, PasswordField } from "@/features/sign-in/components/fields";
import { SetUpTwoFactor } from "@/features/sign-in/components/set-up-two-factor";
import { Button } from "@/ui/button";
import { useToast } from "@/ui/toast";
import type { ActionResult } from "@/server/define-action";
import { unlinkGitHub } from "../actions";
import { Expandable } from "./expandable";

/** Says that it worked, and shows the page as it is now. */
function useDone() {
  const router = useRouter();
  const showToast = useToast();
  return (text: string) => {
    showToast(text);
    document.getElementById("sign-in-settings")?.focus(); // the form goes away
    router.refresh();
  };
}

function Part({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="border-t border-line-soft pt-3.5">
      <h3 className="font-semibold">{title}</h3>
      <p className="mb-2.5 max-w-[65ch] text-pretty text-mute">{text}</p>
      {children}
    </div>
  );
}

function Password({ hasPassword }: { hasPassword: boolean }) {
  const t = useTranslations();
  const done = useDone();
  return (
    <Part
      title={t("signIn.password")}
      text={t(hasPassword ? "accountSettings.passwordOn" : "accountSettings.passwordOff")}
    >
      <Expandable
        label={t(hasPassword ? "accountSettings.changePassword" : "accountSettings.addPassword")}
      >
        {(close) => (
          <AuthForm<ErrorReason | "signInAgain">
            submitLabel={t("signIn.savePassword")}
            errorText={(reason) =>
              t(
                reason === "wrongPassword"
                  ? "accountSettings.wrongPassword"
                  : reason === "signInAgain"
                    ? "errors.sign_in_again"
                    : `signIn.${reason}`,
              )
            }
            onSubmit={async (fields) => {
              const newPassword = field(fields, "password");
              const { error } = hasPassword
                ? await authClient.changePassword({
                    currentPassword: field(fields, "currentPassword"),
                    newPassword,
                  })
                : await authClient.$fetch("/set-password", {
                    method: "POST",
                    body: { newPassword },
                  });
              if (error) {
                const { code } = error as { code?: string };
                if (code === "SIGN_IN_AGAIN") return "signInAgain";
                return reasonOfCode(code) ?? errorReason(error, "wrongPassword");
              }
              close();
              done(t("accountSettings.passwordSaved"));
            }}
          >
            {hasPassword && (
              <PasswordField label={t("accountSettings.currentPassword")} name="currentPassword" />
            )}
            <NewPasswordField label={t("signIn.newPassword")} />
          </AuthForm>
        )}
      </Expandable>
    </Part>
  );
}

/** What GitHub's way back says in the address. Anyone can write one, so the rest gets one general text. */
const refusalOf = (code: string) =>
  code === "email_does_not_match" || code === "unable_to_link_account"
    ? "accountSettings.gitHubOtherEmail"
    : code === "account_already_linked_to_different_user"
      ? "accountSettings.gitHubTaken"
      : "accountSettings.gitHubFailed";

type Refusal = ReturnType<typeof refusalOf> | Extract<ActionResult<void>, { ok: false }>["message"];

function GitHub({ methods, error }: { methods: SignInMethods; error: string | undefined }) {
  const t = useTranslations();
  const done = useDone();
  const [isBusy, start] = useTransition();
  const [refusal, setRefusal] = useState<Refusal | undefined>(
    error === undefined ? undefined : refusalOf(error),
  );
  const { hasGitHub, hasPassword } = methods;

  const link = () => {
    start(async () => {
      setRefusal(undefined);
      const { error: failed } = await authClient
        .linkSocial({ provider: "github", callbackURL: "/account", errorCallbackURL: "/account" })
        .catch(() => ({ error: { status: 0 } }));
      // When it worked, the browser is on its way to GitHub.
      if (failed) setRefusal("accountSettings.gitHubFailed");
    });
  };
  const unlink = () => {
    start(async () => {
      setRefusal(undefined);
      const result = await unlinkGitHub(undefined).catch(() => null);
      if (result?.ok) done(t("accountSettings.gitHubUnlinked"));
      else setRefusal(result?.message ?? "errors.unexpected");
    });
  };
  const isLast = hasGitHub && !hasPassword;
  return (
    <Part
      title="GitHub"
      text={t(
        isLast
          ? "accountSettings.gitHubLast"
          : hasGitHub
            ? "accountSettings.gitHubOn"
            : "accountSettings.gitHubOff",
      )}
    >
      {refusal && (
        <p role="alert" className="mb-2.5 max-w-[65ch] font-semibold">
          {t(refusal)}
        </p>
      )}
      {!isLast && (
        <Button
          aria-disabled={isBusy}
          onClick={() => {
            if (!isBusy) (hasGitHub ? unlink : link)();
          }}
        >
          {t(hasGitHub ? "accountSettings.unlinkGitHub" : "accountSettings.linkGitHub")}
        </Button>
      )}
    </Part>
  );
}

function TwoFactor({ methods, isOwner }: { methods: SignInMethods; isOwner: boolean }) {
  const t = useTranslations();
  const done = useDone();
  const { hasTwoFactor, hasPassword, hasGitHub } = methods;
  const text = isOwner
    ? "accountSettings.twoFactorOwner"
    : hasTwoFactor
      ? "accountSettings.twoFactorOn"
      : hasPassword
        ? "accountSettings.twoFactorOff"
        : "accountSettings.twoFactorNeedsPassword";
  return (
    <Part
      title={t("accountSettings.twoFactor")}
      text={[
        t(text),
        ...(hasGitHub && hasPassword ? [t("accountSettings.twoFactorGitHub")] : []),
      ].join(" ")}
    >
      {!isOwner && hasPassword && !hasTwoFactor && (
        <Expandable label={t("accountSettings.turnOn")}>
          {(close) => (
            <SetUpTwoFactor
              intro={t("accountSettings.enterPassword")}
              wrongPassword={t("accountSettings.wrongPassword")}
              onDone={() => {
                close();
                done(t("accountSettings.twoFactorIsOn"));
              }}
            />
          )}
        </Expandable>
      )}
      {!isOwner && hasTwoFactor && (
        <Expandable label={t("accountSettings.turnOff")}>
          {(close) => (
            <AuthForm
              submitLabel={t("accountSettings.turnOff")}
              errorText={(reason) =>
                t(reason === "wrongPassword" ? "accountSettings.wrongPassword" : `signIn.${reason}`)
              }
              onSubmit={async (fields) => {
                const { error } = await authClient.twoFactor.disable({
                  password: field(fields, "password"),
                });
                if (error) return errorReason(error, "wrongPassword");
                close();
                done(t("accountSettings.twoFactorIsOff"));
              }}
            >
              <PasswordField />
            </AuthForm>
          )}
        </Expandable>
      )}
    </Part>
  );
}

type Props = {
  methods: SignInMethods;
  isOwner: boolean;
  /** Whether GitHub sign-in exists here. A computer may have no keys for it. */
  canLinkGitHub: boolean;
  /** Why GitHub's way back failed. */
  error?: string | undefined;
};

/** The ways to sign in: change them, add one, take one away. */
export function SignInSettings({ methods, isOwner, canLinkGitHub, error }: Props) {
  return (
    <div className="flex flex-col gap-4">
      <Password hasPassword={methods.hasPassword} />
      {!isOwner && (canLinkGitHub || methods.hasGitHub) && (
        <GitHub methods={methods} error={error} />
      )}
      <TwoFactor methods={methods} isOwner={isOwner} />
    </div>
  );
}
