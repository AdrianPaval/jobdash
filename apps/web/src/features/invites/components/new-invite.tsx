"use client";

import type { NewInvite as NewInviteInput } from "@jobdash/core/schemas";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/ui/button";
import { CopyLine } from "@/ui/copy-line";
import { Field, SelectField } from "@/ui/field";
import { focusOnArrival, SECTION_HEADING } from "@/ui/section-heading";
import { createInvite } from "../actions";

type Props = {
  /** How long an invite may stay open, in days, and how many may use it. From core: a client can't load its schemas. */
  dayChoices: readonly NewInviteInput["days"][];
  mostUses: number;
};
/** Issues an invite, and shows its link this one time. */
export function NewInvite({ dayChoices, mostUses }: Props) {
  const t = useTranslations();
  const router = useRouter();
  const [isCreating, start] = useTransition();
  const [error, setError] = useState("");
  const [code, setCode] = useState<string>();
  const [email, setEmail] = useState("");
  const [maxUses, setMaxUses] = useState("1");

  function create(fields: FormData) {
    const role = fields.get("role") === "member" ? "member" : "user";
    const lang = fields.get("lang") === "it" ? "it" : "en";
    const days = dayChoices.find((choice) => String(choice) === fields.get("days")) ?? 7;
    const only = email.trim();
    setError("");
    setCode(undefined);
    start(async () => {
      const result = await createInvite({
        ...{ role, lang, days },
        maxUses: only ? 1 : Number(maxUses),
        ...(only && { email: only }),
      }).catch(() => null);
      if (result?.ok) {
        setCode(result.value.code);
        setEmail("");
        router.refresh();
      } else setError(t(result ? result.message : "errors.unexpected"));
    });
  }

  const texts = {
    copy: t("admin.copy"),
    copied: t("admin.copied"),
    copyFailed: t("admin.copyFailed"),
  };
  return (
    <section className="max-w-[720px] rounded-sheet border border-line bg-sheet px-5 py-5 md:px-[26px]">
      <h2 className={`${SECTION_HEADING} mb-1`}>{t("invites.new")}</h2>
      <p className="mb-3.5 max-w-[65ch] text-pretty text-mute">{t("invites.about")}</p>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isCreating) create(new FormData(event.currentTarget));
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label={t("invites.role")} name="role">
            <option value="user">{t("admin.role.user")}</option>
            <option value="member">{t("admin.role.member")}</option>
          </SelectField>
          <SelectField label={t("invites.language")} name="lang">
            <option value="en">{t("admin.language.en")}</option>
            <option value="it">{t("admin.language.it")}</option>
          </SelectField>
          <SelectField label={t("invites.days")} name="days" defaultValue={7}>
            {dayChoices.map((days) => (
              <option key={days} value={days}>
                {t("invites.dayCount", { days })}
              </option>
            ))}
          </SelectField>
          <Field
            label={t("invites.maxUses")}
            type="number"
            min={1}
            max={mostUses}
            required
            disabled={email.trim() !== ""}
            value={email.trim() ? "1" : maxUses}
            onChange={(event) => {
              setMaxUses(event.target.value);
            }}
          />
        </div>
        <Field
          label={t("invites.email")}
          help={t("invites.emailHelp")}
          type="email"
          autoComplete="off"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
          }}
        />
        <Button type="submit" variant="ink" aria-disabled={isCreating} className="self-start">
          {t("invites.create")}
        </Button>
        <p role="alert" className="font-semibold empty:hidden">
          {error}
        </p>
      </form>
      {code && (
        <div className="mt-5 flex flex-col gap-3 border-t border-line-soft pt-4">
          <div>
            <h3 ref={focusOnArrival} tabIndex={-1} className={SECTION_HEADING}>
              {t("invites.ready")}
            </h3>
            <p className="mt-1 text-mute">{t("invites.once")}</p>
          </div>
          <CopyLine
            label={t("invites.link")}
            value={`${window.location.origin}/invite#${code}`}
            texts={texts}
          />
          <CopyLine label={t("invites.code")} value={code} texts={texts} />
        </div>
      )}
    </section>
  );
}
