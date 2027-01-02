"use client";

import type { AiCaps as Caps } from "@jobdash/core/schemas";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { SECTION_HEADING } from "@/ui/section-heading";
import { saveAiCaps } from "../actions";

const SHARED = ["globalMonth", "extractionDay", "guestPool"] as const;
const PER_PERSON = ["guestDay", "guestMonth", "memberDay", "memberMonth"] as const;

/** What AI may spend, limit by limit. `most` comes from core: a client can't load its schemas. */
export function AiCaps({ caps, most }: { caps: Caps; most: number }) {
  const t = useTranslations();
  const router = useRouter();
  const [isSaving, start] = useTransition();
  const [message, setMessage] = useState("");

  function save(fields: FormData) {
    const of = (name: keyof Caps) => Number(fields.get(name));
    setMessage("");
    start(async () => {
      const result = await saveAiCaps({
        ...{ globalMonth: of("globalMonth"), extractionDay: of("extractionDay") },
        ...{ guestPool: of("guestPool"), guestDay: of("guestDay"), guestMonth: of("guestMonth") },
        ...{ memberDay: of("memberDay"), memberMonth: of("memberMonth") },
      }).catch(() => null);
      setMessage(t(result?.ok ? "ai.saved" : result ? result.message : "errors.unexpected"));
      if (result?.ok) router.refresh();
    });
  }

  const group = (title: string, names: readonly (keyof Caps)[]) => (
    <fieldset>
      <legend className="mb-2 font-bold">{title}</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        {names.map((name) => (
          <Field
            key={name}
            label={t(`ai.${name}`)}
            name={name}
            type="number"
            inputMode="decimal"
            min={0}
            max={most}
            step={0.01}
            required
            defaultValue={caps[name]}
          />
        ))}
      </div>
    </fieldset>
  );
  return (
    <section
      aria-labelledby="ai-limits"
      className="max-w-[720px] rounded-sheet border border-line bg-sheet px-5 py-5 md:px-[26px]"
    >
      <h2 id="ai-limits" className={`${SECTION_HEADING} mb-1`}>
        {t("ai.limits")}
      </h2>
      <p className="mb-4 max-w-[65ch] text-pretty text-mute">{t("ai.limitsAbout")}</p>
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isSaving) save(new FormData(event.currentTarget));
        }}
      >
        {group(t("ai.shared"), SHARED)}
        <div>
          {group(t("ai.perPerson"), PER_PERSON)}
          <p className="mt-2 text-meta text-mute">{t("ai.ownerNote")}</p>
        </div>
        <Button type="submit" variant="ink" aria-disabled={isSaving} className="self-start">
          {t("ai.save")}
        </Button>
        <p role="status" className="font-semibold empty:hidden">
          {message}
        </p>
      </form>
    </section>
  );
}
