"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { formatLongDay } from "@/i18n/format-date";
import { Field } from "@/ui/field";
import { useToast } from "@/ui/toast";
import { undoSent } from "../actions";
import { localDay } from "../calendar";
import { CvSelect, suggestCv, type CvChoice } from "./cv-select";

/** The CV and the day of something that was sent. `read` gives them, or null once it has said what is wrong. */
export function useSentFields(cvs: CvChoice[]) {
  const t = useTranslations("applications");
  const locale = useLocale();
  const [cvId, setCvId] = useState(() => suggestCv(cvs));
  const [today] = useState(() => localDay());
  const [sentOn, setSentOn] = useState(today);
  const [dateError, setDateError] = useState("");
  const dateField = useRef<HTMLInputElement>(null);
  const read = () => {
    // A year that is still being typed is such as 0002.
    const problem = sentOn < "2000" ? "noDay" : sentOn > localDay() ? "futureDay" : null;
    setDateError(problem ? t(problem) : "");
    if (!problem) return { cvId: cvId || null, sentOn };
    dateField.current?.focus();
    return null;
  };
  const fields = (
    <>
      <CvSelect cvs={cvs} value={cvId} onChange={setCvId} />
      <Field
        ref={dateField}
        type="date"
        label={t("dateSent")}
        // A browser in another language may put the month first, so the day is there in words too.
        help={sentOn >= "2000" ? formatLongDay(sentOn, locale) : undefined}
        error={dateError || undefined}
        value={sentOn}
        min="2000-01-01"
        max={today}
        required
        onChange={({ target: { value } }) => {
          setSentOn(value);
          setDateError("");
        }}
      />
    </>
  );
  return { fields, read };
}

/** Says that an application was sent, and offers to undo that. */
export function useSaySent(onUndone?: (id: string) => void) {
  const t = useTranslations();
  const router = useRouter();
  const showToast = useToast();
  const undo = async (id: string) => {
    const result = await undoSent({ id }).catch(() => null);
    // The message may outlive the page it came from, and the page of the CV that was sent is gone now.
    if (result?.ok && window.location.pathname === `/applications/${id}/cv`)
      router.push(`/applications/${id}`);
    else router.refresh();
    if (!result?.ok) {
      showToast(t(result?.message ?? "errors.unexpected"));
      return;
    }
    showToast(t("applications.backInApplyNext"));
    onUndone?.(id);
  };
  return (id: string) => {
    showToast(t("applications.sent"), {
      label: t("applications.undo"),
      run: () => void undo(id),
    });
  };
}
