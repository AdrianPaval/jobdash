"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { AuthForm, field } from "@/features/sign-in/components/auth-form";
import type { Refusal } from "@/server/define-action";
import { Expandable } from "@/ui/expandable";
import { Field } from "@/ui/field";
import { purgeSource } from "../actions";

type Props = {
  sourceKey: string;
  name: string;
  isPurging: boolean;
  /** Of the text that says so, which also explains why the switch is locked. */
  noteId: string;
};

/** Deletes everything we have from a source. It asks for the name, because it can't be undone. */
export function PurgeSource({ sourceKey, name, isPurging, noteId }: Props) {
  const t = useTranslations();
  const router = useRouter();
  const [isStarted, setIsStarted] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (isStarted) note.current?.focus(); // the form that had the focus is gone, and this is read out
  }, [isStarted]);
  return (
    <div className="border-t border-line-soft px-3 py-2.5">
      {isPurging || isStarted ? (
        <p id={noteId} ref={note} tabIndex={-1} className="max-w-[65ch] font-semibold">
          {t(isPurging ? "ingest.purging" : "ingest.purgeStarted")}
        </p>
      ) : (
        <Expandable label={t("ingest.purge", { name })} cancel={t("ingest.cancel")}>
          {() => (
            <AuthForm<Refusal>
              submitLabel={t("ingest.purgeConfirm")}
              errorText={(reason) => t(reason === "failed" ? "errors.unexpected" : reason)}
              onSubmit={async (fields) => {
                const result = await purgeSource({ key: sourceKey, name: field(fields, "name") });
                if (!result.ok) return result.message;
                setIsStarted(true);
                router.refresh();
              }}
            >
              <p className="text-pretty">{t("ingest.purgeAbout", { name })}</p>
              <Field
                label={t("ingest.purgeType", { name })}
                name="name"
                autoComplete="off"
                autoCapitalize="none"
                required
              />
            </AuthForm>
          )}
        </Expandable>
      )}
    </div>
  );
}
