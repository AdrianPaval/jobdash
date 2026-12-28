import type { RoleOption } from "@jobdash/core";
import { useLocale, useTranslations } from "next-intl";

/** The choices of a target role, in the language of the page. */
export function RoleOptions({ roles }: { roles: RoleOption[] }) {
  const t = useTranslations("cvs");
  const locale = useLocale() === "it" ? "it" : "en";
  return (
    <>
      <option value="">{t("noRole")}</option>
      {roles
        .toSorted((a, b) => a.label[locale].localeCompare(b.label[locale]))
        .map(({ id, label }) => (
          <option key={id} value={id}>
            {label[locale]}
          </option>
        ))}
    </>
  );
}
