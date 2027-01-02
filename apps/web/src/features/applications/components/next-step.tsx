"use client";

import type { NextStep } from "@jobdash/core";
import { Check, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { formatLongDay } from "@/i18n/format-date";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { SECTION_HEADING } from "@/ui/section-heading";
import { useToast } from "@/ui/toast";
import { setNextStep } from "../actions";
import { NextStepDay } from "./next-step-day";

type Props = { id: string; nextStep: NextStep | null; serverDay: string };

/** The one thing planned for an application. It is changed in its place. */
export function NextStepCard({ id, nextStep, serverDay }: Props) {
  const t = useTranslations();
  const router = useRouter();
  const showToast = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [isBusy, start] = useTransition();
  const opener = useRef<HTMLButtonElement>(null);
  /** What had the focus is about to go: the button that takes its place gets it. */
  const focusNext = useRef(false);
  useEffect(() => {
    if (!focusNext.current || isEditing) return;
    focusNext.current = false;
    opener.current?.focus();
  }, [isEditing, nextStep]);

  const close = () => {
    focusNext.current = true;
    setIsEditing(false);
  };
  const save = async (wanted: NextStep | null) => {
    const result = await setNextStep({ id, nextStep: wanted }).catch(() => null);
    router.refresh();
    if (result?.ok) return result.value;
    showToast(t(result?.message ?? "errors.unexpected"));
    return null;
  };
  const undo = async (previous: NextStep) => {
    if (await save(previous)) showToast(t("applications.undone"));
  };
  const done = () => {
    if (isBusy) return;
    start(async () => {
      focusNext.current = true;
      const saved = await save(null);
      if (!saved) return;
      const { previous } = saved;
      showToast(
        t("applications.nextDone"),
        previous ? { label: t("applications.undo"), run: () => void undo(previous) } : undefined,
      );
    });
  };

  return (
    <section
      aria-labelledby="next-step"
      className="mb-3.5 rounded-sheet border border-line bg-sheet px-[18px] py-4"
    >
      <div
        className={
          isEditing
            ? ""
            : "flex flex-wrap items-center gap-x-[22px] gap-y-2.5 md:grid md:grid-cols-[auto_minmax(0,1fr)_auto]"
        }
      >
        <h2 id="next-step" className={`${SECTION_HEADING} ${isEditing ? "mb-2.5" : ""} w-full`}>
          {t("applications.nextStep")}
        </h2>
        {isEditing ? (
          <NextStepForm
            nextStep={nextStep}
            onCancel={close}
            onSave={async (wanted) => {
              if (!(await save(wanted))) return;
              close();
              showToast(t("applications.nextSaved"));
            }}
          />
        ) : (
          <>
            <div className="min-w-0">
              {nextStep ? (
                <NextStepDay nextStep={nextStep} serverDay={serverDay} size="card" />
              ) : (
                <p className="text-mute">{t("applications.nothingPlanned")}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {nextStep && (
                <Button
                  size="small"
                  aria-disabled={isBusy}
                  onClick={done}
                  className="phone:min-h-10"
                >
                  <Check aria-hidden size={16} />
                  {t("applications.done")}
                </Button>
              )}
              <Button
                ref={opener}
                size="small"
                variant={nextStep ? "ghost" : "secondary"}
                onClick={() => {
                  setIsEditing(true);
                }}
                className="phone:min-h-10"
              >
                {!nextStep && <Plus aria-hidden size={16} />}
                {t(nextStep ? "applications.change" : "applications.addNext")}
              </Button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

type FormProps = {
  nextStep: NextStep | null;
  onSave: (nextStep: NextStep) => Promise<void>;
  onCancel: () => void;
};

function NextStepForm({ nextStep, onSave, onCancel }: FormProps) {
  const t = useTranslations("applications");
  const locale = useLocale();
  const [isBusy, start] = useTransition();
  const [on, setOn] = useState(nextStep?.on ?? "");
  const [label, setLabel] = useState(nextStep?.label ?? "");
  const [error, setError] = useState("");
  const day = useRef<HTMLInputElement>(null);
  useEffect(() => {
    day.current?.focus();
  }, []);
  // A year that is still being typed is such as 0002.
  const isDay = on >= "2000";
  return (
    <form
      noValidate
      onKeyDown={(event) => {
        if (event.key === "Escape") onCancel();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (isBusy) return;
        if (!isDay) {
          setError(t("noDay"));
          day.current?.focus();
          return;
        }
        start(() => onSave({ on, label: label.trim() || null }));
      }}
    >
      <div className="grid gap-x-3.5 gap-y-3 md:grid-cols-[220px_minmax(0,1fr)]">
        <Field
          ref={day}
          type="date"
          label={t("nextDay")}
          help={isDay ? formatLongDay(on, locale) : undefined}
          error={error || undefined}
          value={on}
          min="2000-01-01"
          max="9999-12-31"
          required
          onChange={({ target: { value } }) => {
            setOn(value);
            setError("");
          }}
        />
        <Field
          label={t("nextWhat")}
          placeholder={t("nextExample")}
          value={label}
          maxLength={80}
          onChange={({ target: { value } }) => {
            setLabel(value);
          }}
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="submit"
          size="small"
          variant="ink"
          aria-disabled={isBusy}
          className="phone:min-h-10"
        >
          {t("save")}
        </Button>
        <Button size="small" variant="ghost" onClick={onCancel} className="phone:min-h-10">
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
