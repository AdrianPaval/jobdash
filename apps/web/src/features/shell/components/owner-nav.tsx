import { getTranslations } from "next-intl/server";
import { OwnerLinks } from "./owner-links";

/** The way between the invites and those who used them. Its texts travel only to the owner. */
export async function PeopleNav() {
  const t = await getTranslations("admin");
  const links = [
    { href: "/admin/invites", label: t("invites") },
    { href: "/admin/users", label: t("users") },
  ];
  return (
    <nav aria-label={t("pages")} className="mb-4">
      <OwnerLinks links={links} />
    </nav>
  );
}

/** The way between what everybody sees of the sources and where the owner manages them. */
export async function SourcesNav() {
  const t = await getTranslations();
  const links = [
    { href: "/sources", label: t("admin.sources.overview") },
    { href: "/admin", label: t("admin.sources.manage") },
  ];
  return (
    <nav aria-label={t("shell.sources")} className="mb-4">
      <OwnerLinks links={links} />
    </nav>
  );
}
