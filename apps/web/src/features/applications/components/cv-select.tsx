"use client";

import { useTranslations } from "next-intl";
import { SelectField } from "@/ui/field";

/** A CV to say that it was sent. One that can't be read can't be chosen. */
export type CvChoice = { id: string; name: string; isActive: boolean; isDamaged: boolean };

/** The active CV, or "" for none. */
export const suggestCv = (cvs: CvChoice[]) =>
  cvs.find(({ isActive, isDamaged }) => isActive && !isDamaged)?.id ?? "";

type Props = {
  cvs: CvChoice[];
  /** The ID of one, or "" for "No CV recorded". */
  value: string;
  onChange: (cvId: string) => void;
};

/** Which CV was sent: the active one first, and none is a choice. */
export function CvSelect({ cvs, value, onChange }: Props) {
  const t = useTranslations("applications");
  const active = cvs.find(({ isActive }) => isActive);
  const others = cvs.filter((one) => one !== active);
  const option = ({ id, name, isDamaged }: CvChoice) => (
    <option key={id} value={id} disabled={isDamaged}>
      {isDamaged ? t("needsRepair", { name }) : name}
    </option>
  );
  const why = value === active?.id ? `${t("activeCv")}. ` : "";
  return (
    <SelectField
      label={t("cv")}
      help={value ? `${why}${t("frozen")}` : t("noCvHelp")}
      value={value}
      onChange={({ target }) => {
        onChange(target.value);
      }}
    >
      {active && <optgroup label={t("suggested")}>{option(active)}</optgroup>}
      {others.length > 0 && <optgroup label={t("otherCvs")}>{others.map(option)}</optgroup>}
      <option value="">{t("noCv")}</option>
    </SelectField>
  );
}
