import type { Role } from "@jobdash/core";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { LanguageControl } from "@/features/display/components/language-control";
import { ThemeControl } from "@/features/display/components/theme-control";
import type { Theme } from "@/features/display/options";
import { SignOutButton } from "@/features/sign-in/components/sign-out-button";
import { buttonClass } from "@/ui/button";
import { SECTION_HEADING } from "@/ui/section-heading";

const SHEET = "max-w-[720px] rounded-sheet border border-line bg-sheet px-4 py-4 md:px-5";
const ABOUT = { admin: "aboutAdmin", member: "aboutMember", user: "aboutUser" } as const;

/** Which account this is, and what it is for. */
export function SignedInAs({ email, role }: { email: string; role: Role }) {
  const t = useTranslations();
  return (
    <section aria-labelledby="signed-in-as" className={SHEET}>
      <h2 id="signed-in-as" className={`${SECTION_HEADING} mb-2`}>
        {t("account.signedInAs")}
      </h2>
      <p className="font-semibold [overflow-wrap:anywhere]">{email}</p>
      <p className="mb-3.5 max-w-[65ch] text-pretty">
        <span className="font-semibold">{t(`admin.role.${role}`)}</span>
        {" · "}
        {t(`account.${ABOUT[role]}`)}
      </p>
      <SignOutButton place="page" />
    </section>
  );
}

/** The owner's way to the invites: how many are active, and where to make one. */
export function OwnerInvites({ active }: { active: number }) {
  const t = useTranslations("account");
  return (
    <section aria-labelledby="invites" className={SHEET}>
      <h2 id="invites" className={`${SECTION_HEADING} mb-2`}>
        {t("invites")}
      </h2>
      <div className="mb-3.5 flex max-w-[65ch] flex-col gap-1 text-pretty">
        <p>{t("active", { count: active })}</p>
        <p className="text-mute">{t("once")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href="/admin/invites" className={buttonClass()}>
          {t("open")}
        </Link>
        <Link
          href="/admin/users"
          className="inline-flex min-h-6 items-center font-semibold underline underline-offset-2"
        >
          {t("users")}
        </Link>
      </div>
    </section>
  );
}

/** How the app looks in this browser: the choices are kept in cookies, not in the account. */
export function DisplaySection({ theme }: { theme: Theme }) {
  const t = useTranslations();
  const label = "mb-1 text-label font-semibold text-mute";
  return (
    <section aria-labelledby="display" className={SHEET}>
      <h2 id="display" className={`${SECTION_HEADING} mb-2`}>
        {t("account.display")}
      </h2>
      <div className="flex flex-wrap gap-x-8 gap-y-3.5">
        <div>
          <p aria-hidden className={label}>
            {t("shell.language")}
          </p>
          <LanguageControl place="page" />
        </div>
        <div>
          <p aria-hidden className={label}>
            {t("shell.theme")}
          </p>
          <ThemeControl theme={theme} />
        </div>
      </div>
    </section>
  );
}
