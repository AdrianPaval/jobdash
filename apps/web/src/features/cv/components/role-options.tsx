import type { Cv, RoleOption } from "@jobdash/core";
import { useLocale, useTranslations } from "next-intl";

type Props = {
  roles: RoleOption[];
  /** The CV's own role is a choice too, even when it has left the list since. */
  current?: Pick<Cv, "targetRoleId" | "role">;
};

/** The choices of a target role, in the language of the page. */
export function RoleOptions({ roles, current }: Props) {
  const t = useTranslations("cvs");
  const locale = useLocale() === "it" ? "it" : "en";
  const { targetRoleId: id = null, role = null } = current ?? {};
  const isMissing = id !== null && role && !roles.some((one) => one.id === id);
  const choices = isMissing ? [...roles, { id, label: role }] : roles;
  return (
    <>
      <option value="">{t("noRole")}</option>
      {choices
        .toSorted((a, b) => a.label[locale].localeCompare(b.label[locale]))
        .map(({ id, label }) => (
          <option key={id} value={id}>
            {label[locale]}
          </option>
        ))}
    </>
  );
}
