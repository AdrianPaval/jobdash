import { getTranslations } from "next-intl/server";
import { OwnerLinks } from "./owner-links";

/** The way between the owner's pages. Its texts travel only to the owner. */
export async function OwnerNav() {
  const t = await getTranslations("admin");
  const links = [
    { href: "/admin", label: t("runs") },
    { href: "/admin/invites", label: t("invites") },
    { href: "/admin/users", label: t("users") },
  ];
  return (
    <nav aria-label={t("pages")} className="mb-4">
      <OwnerLinks links={links} />
    </nav>
  );
}
