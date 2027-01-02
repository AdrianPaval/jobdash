import type { Role, SignInMethods } from "@jobdash/core";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { LanguageControl } from "@/features/display/components/language-control";
import { ThemeControl } from "@/features/display/components/theme-control";
import type { Theme } from "@/features/display/options";
import { SignOutButton } from "@/features/sign-in/components/sign-out-button";
import { buttonClass, ButtonLink } from "@/ui/button";
import { SECTION_HEADING } from "@/ui/section-heading";
import { DeleteAccount } from "./delete-account";
import { SignInSettings } from "./sign-in-settings";

const SHEET = "max-w-[720px] rounded-sheet border border-line bg-sheet px-4 py-4 md:px-5";
const LINK = "inline-flex min-h-6 items-center font-semibold underline underline-offset-2";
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
        <Link href="/admin/users" className={LINK}>
          {t("users")}
        </Link>
      </div>
    </section>
  );
}

/** The owner's way to the AI settings. */
export function OwnerAi() {
  const t = useTranslations("account.ai");
  return (
    <section aria-labelledby="ai" className={SHEET}>
      <h2 id="ai" className={`${SECTION_HEADING} mb-2`}>
        {t("title")}
      </h2>
      <p className="mb-3.5 max-w-[65ch] text-pretty">{t("about")}</p>
      <Link href="/admin/ai" className={buttonClass()}>
        {t("open")}
      </Link>
    </section>
  );
}

/** Where the jobs come from, for everybody. The owner manages the sources there too. */
export function JobSources({ isOwner }: { isOwner: boolean }) {
  const t = useTranslations("account.sources");
  return (
    <section aria-labelledby="job-sources" className={SHEET}>
      <h2 id="job-sources" className={`${SECTION_HEADING} mb-2`}>
        {t("title")}
      </h2>
      <div className="mb-3.5 flex max-w-[65ch] flex-col gap-1 text-pretty">
        <p>{t("about")}</p>
        {isOwner && <p className="text-mute">{t("aboutOwner")}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href="/sources" className={buttonClass()}>
          {t("open")}
        </Link>
        {isOwner && (
          <Link href="/admin" className={LINK}>
            {t("manage")}
          </Link>
        )}
      </div>
    </section>
  );
}

/** How this user signs in. */
export function SignInSection(props: {
  methods: SignInMethods;
  isOwner: boolean;
  canLinkGitHub: boolean;
  error?: string | undefined;
}) {
  const t = useTranslations("accountSettings");
  const headingId = "sign-in-settings";
  return (
    <section aria-labelledby={headingId} className={SHEET}>
      <h2 id={headingId} tabIndex={-1} className={`${SECTION_HEADING} mb-3`}>
        {t("signIn")}
      </h2>
      <SignInSettings {...props} headingId={headingId} />
    </section>
  );
}

/** What the app holds about this user: a copy of it, and its end. The owner's account has no end. */
export function YourData({ isOwner }: { isOwner: boolean }) {
  const t = useTranslations("accountSettings");
  return (
    <section aria-labelledby="your-data" className={SHEET}>
      <h2 id="your-data" className={`${SECTION_HEADING} mb-2`}>
        {t("data")}
      </h2>
      <p className="mb-3.5 max-w-[65ch] text-pretty">{t("exportAbout")}</p>
      {/* No `download`: after the session's end that would save the sign-in page as a file. */}
      <ButtonLink href="/api/account/export">{t("export")}</ButtonLink>
      <div className="mt-4 border-t border-line-soft pt-3.5">
        <h3 className="font-semibold">{t("delete")}</h3>
        <p className={`max-w-[65ch] text-pretty text-mute ${isOwner ? "" : "mb-2.5"}`}>
          {t(isOwner ? "deleteOwner" : "deleteAbout")}
        </p>
        {!isOwner && <DeleteAccount />}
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
