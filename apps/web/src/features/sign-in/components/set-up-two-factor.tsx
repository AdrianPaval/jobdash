"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Checkbox } from "@/ui/checkbox";
import { focusOnArrival, SECTION_HEADING } from "@/ui/section-heading";
import { authClient, errorReason, signedInReason } from "./auth-client";
import { AuthForm, field } from "./auth-form";
import { CodeField, PasswordField } from "./fields";
import { QrCode } from "./qr-code";

type Enrolment = { totpURI: string; backupCodes: string[] };

type Props = {
  /** What stands above the password. Left out for the owner, who must do this to get in. */
  intro?: string;
  wrongPassword?: string;
  onDone?: () => void;
};

const enter = () => {
  window.location.assign("/jobs");
};

/** Turns on the second step at sign-in: the password, the key and backup codes, then a first code. */
export function SetUpTwoFactor({ intro, wrongPassword, onDone = enter }: Props) {
  const t = useTranslations("signIn");
  const [enrolment, setEnrolment] = useState<Enrolment>();

  if (!enrolment) {
    return (
      <AuthForm
        key="password"
        submitLabel={t("continue")}
        errorText={(reason) => (reason === "wrongPassword" && wrongPassword) || t(reason)}
        onSubmit={async (fields) => {
          const { data, error } = await authClient.twoFactor.enable({
            password: field(fields, "password"),
          });
          if (error) return signedInReason(error);
          if (!("totpURI" in data)) return "failed";
          setEnrolment(data);
        }}
      >
        <p className="text-mute">{intro ?? t("setUpIntro")}</p>
        <PasswordField />
      </AuthForm>
    );
  }

  const key = new URL(enrolment.totpURI).searchParams.get("secret") ?? "";
  return (
    <AuthForm
      key="code"
      submitLabel={t("finish")}
      errorText={t}
      onSubmit={async (fields) => {
        const { error } = await authClient.twoFactor.verifyTotp({ code: field(fields, "code") });
        if (error) return errorReason(error, "wrongCode");
        onDone();
      }}
    >
      <section>
        <h2 ref={focusOnArrival} tabIndex={-1} className={`${SECTION_HEADING} mb-1`}>
          {t("keyTitle")}
        </h2>
        <p className="mb-3 text-mute">{t("addKey")}</p>
        <div className="flex flex-wrap items-start gap-4">
          <QrCode text={enrolment.totpURI} label={t("qrCode")} />
          <div className="min-w-0 flex-1 basis-40">
            <p>
              <code className="[word-spacing:0.2em]">{key.match(/.{1,4}/g)?.join(" ")}</code>
            </p>
            <p className="mt-3">
              <a href={enrolment.totpURI} className="font-semibold underline underline-offset-2">
                {t("openApp")}
              </a>
            </p>
          </div>
        </div>
      </section>
      <section>
        <h2 className={`${SECTION_HEADING} mb-1`}>{t("codesTitle")}</h2>
        <p className="mb-3 text-mute">{t("saveCodes")}</p>
        <ul className="mb-3 grid grid-cols-2 gap-x-4 gap-y-1 rounded-control border border-line bg-ground px-3 py-2">
          {enrolment.backupCodes.map((code) => (
            <li key={code}>
              <code>{code}</code>
            </li>
          ))}
        </ul>
        <Checkbox label={t("codesSaved")} required />
      </section>
      <section>
        <h2 className={`${SECTION_HEADING} mb-3`}>{t("codeTitle")}</h2>
        <CodeField />
      </section>
    </AuthForm>
  );
}
