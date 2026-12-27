"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Checkbox } from "@/ui/checkbox";
import { authClient, errorKey } from "./auth-client";
import { AuthForm, field } from "./auth-form";
import { CodeField, PasswordField } from "./fields";
import { QrCode } from "./qr-code";

type Enrolment = { totpURI: string; backupCodes: string[] };

const HEADING = "mb-1 font-display text-[17px] leading-[1.2] font-bold outline-none";

/** Outside the component, so that React calls it once and not after every render. */
const focusOnArrival = (heading: HTMLElement | null) => heading?.focus();

export function SetUpTwoFactor() {
  const t = useTranslations("signIn");
  const [enrolment, setEnrolment] = useState<Enrolment>();

  if (!enrolment) {
    return (
      <AuthForm
        key="password"
        submitLabel={t("continue")}
        failedMessage={t("failed")}
        onSubmit={async (fields) => {
          const { data, error } = await authClient.twoFactor.enable({
            password: field(fields, "password"),
          });
          if (error) return t(errorKey(error, "wrongPassword"));
          if (!("totpURI" in data)) return t("failed");
          setEnrolment(data);
        }}
      >
        <p className="text-mute">{t("setUpIntro")}</p>
        <PasswordField />
      </AuthForm>
    );
  }

  const key = new URL(enrolment.totpURI).searchParams.get("secret") ?? "";
  return (
    <AuthForm
      key="code"
      submitLabel={t("finish")}
      failedMessage={t("failed")}
      onSubmit={async (fields) => {
        const { error } = await authClient.twoFactor.verifyTotp({ code: field(fields, "code") });
        if (error) return t(errorKey(error, "wrongCode"));
        window.location.assign("/jobs");
      }}
    >
      <section>
        <h2 ref={focusOnArrival} tabIndex={-1} className={HEADING}>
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
        <h2 className={HEADING}>{t("codesTitle")}</h2>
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
        <h2 className={`${HEADING} mb-3`}>{t("codeTitle")}</h2>
        <CodeField />
      </section>
    </AuthForm>
  );
}
