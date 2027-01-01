import type { Cv, CvLimits, RoleOption } from "@jobdash/core";
import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useRef } from "react";
import { Checkbox } from "@/ui/checkbox";
import { Field, SelectField } from "@/ui/field";
import { SECTION_HEADING } from "@/ui/section-heading";
import { RoleOptions } from "./role-options";

export type Settings = Pick<Cv, "template" | "templateOptions"> & {
  name: string;
  language: "en" | "it";
  targetRoleId: number | null;
  /** Whether the consent line prints. Null when the CV's text can't be read. */
  privacyConsent: boolean | null;
};

type Props = {
  cv: Cv;
  settings: Settings;
  roles: RoleOption[];
  limits: CvLimits;
  onChange: (settings: Partial<Settings>) => void;
  /** The name to save, which is never empty. */
  onName: (name: string) => void;
};

/** A CV's name, language, target role, template and consent line, folded behind a line that sums them up. */
export function CvSettings({ cv, settings, roles, limits, onChange, onName }: Props) {
  const t = useTranslations("cvs");
  const locale = useLocale() === "it" ? "it" : "en";
  const { name, language, targetRoleId, template, templateOptions, privacyConsent } = settings;
  const privacyHelpId = useId();
  const nameBefore = useRef(cv.name);
  const chosen =
    roles.find(({ id }) => id === targetRoleId)?.label ??
    (targetRoleId === cv.targetRoleId ? cv.role : null);
  return (
    <details className="group">
      <summary className="flex min-h-8 cursor-pointer list-none items-start gap-1.5 rounded-control py-1 hover:bg-hover handheld:min-h-10 [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden size={18} className="mt-px flex-none group-open:rotate-90" />
        <span className="min-w-0">
          <span className={`${SECTION_HEADING} block`}>{t("settings")}</span>
          <span className="block text-meta [overflow-wrap:anywhere] text-mute">
            {[chosen?.[locale] ?? t("noRole"), language.toUpperCase(), t(template)].join(" · ")}
          </span>
        </span>
      </summary>
      <div className="grid gap-4 pt-3">
        <Field
          label={t("name")}
          help={t("namePrivate")}
          error={name.trim() ? undefined : t("nameNeeded")}
          value={name}
          maxLength={limits.name}
          autoComplete="off"
          onFocus={() => {
            nameBefore.current = name.trim() || nameBefore.current;
          }}
          onChange={({ target }) => {
            onChange({ name: target.value });
            // Deleting it letter by letter must not leave the last letter.
            onName(target.value.trim() || nameBefore.current);
          }}
        />
        <SelectField
          label={t("language")}
          help={t("languageNote")}
          value={language}
          onChange={({ target }) => {
            onChange({ language: target.value === "it" ? "it" : "en" });
          }}
        >
          <option value="en">{t("english")}</option>
          <option value="it">{t("italian")}</option>
        </SelectField>
        <SelectField
          label={t("role")}
          help={t("roleHelp")}
          value={targetRoleId ?? ""}
          onChange={({ target }) => {
            onChange({ targetRoleId: target.value ? Number(target.value) : null });
          }}
        >
          <RoleOptions roles={roles} current={cv} />
        </SelectField>
        {privacyConsent !== null && (
          <>
            <SelectField
              label={t("template")}
              value={template}
              onChange={({ target }) => {
                onChange({ template: target.value === "compact" ? "compact" : "letter" });
              }}
            >
              <option value="letter">{t("letter")}</option>
              <option value="compact">{t("compact")}</option>
            </SelectField>
            <div className="grid gap-2">
              {(["techLine", "skillYears"] as const).map((option) => (
                <Checkbox
                  key={option}
                  label={t(option)}
                  checked={templateOptions[option]}
                  onChange={({ target }) => {
                    onChange({ templateOptions: { ...templateOptions, [option]: target.checked } });
                  }}
                />
              ))}
              <div>
                <Checkbox
                  label={t("privacy")}
                  aria-describedby={privacyHelpId}
                  checked={privacyConsent}
                  onChange={({ target }) => {
                    onChange({ privacyConsent: target.checked });
                  }}
                />
                <p id={privacyHelpId} className="mt-1 text-meta text-mute">
                  {t("privacyHelp")}
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </details>
  );
}
