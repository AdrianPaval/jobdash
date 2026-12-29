import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ThemeControl } from "@/features/display/components/theme-control";
import { MoreItems } from "@/features/shell/components/nav-items";
import { PageHeader } from "@/features/shell/components/page-header";
import { SignOutButton } from "@/features/sign-in/components/sign-out-button";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getTheme } from "@/server/display-settings";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("more") };
}

/** The phone's fourth tab: what the rail holds and the two bars don't. */
export default async function MorePage() {
  const [user, theme, t, admin] = await Promise.all([
    requireSignedIn(),
    getTheme(),
    getTranslations("shell"),
    getTranslations("admin"),
  ]);
  return (
    <>
      <PageHeader title={t("more")} />
      <div className="flex max-w-[720px] flex-col items-start gap-5">
        <div className="w-full">
          <MoreItems invites={user.role === "admin" ? admin("invites") : undefined} />
        </div>
        <div>
          <p aria-hidden className="mb-1 text-label font-semibold text-mute">
            {t("theme")}
          </p>
          <ThemeControl theme={theme} place="page" />
        </div>
        <div>
          <p className="mb-2 [overflow-wrap:anywhere] text-mute">
            {t("signedInAs", { email: user.email })} · {admin(`role.${user.role}`)}
          </p>
          <SignOutButton place="page" />
        </div>
      </div>
    </>
  );
}
