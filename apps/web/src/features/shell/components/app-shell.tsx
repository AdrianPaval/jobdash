import type { Role } from "@jobdash/core";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { APP_NAME, APP_NAME_SHORT } from "@/brand";
import { ActiveCv } from "@/features/cv/components/active-cv";
import { LanguageControl } from "@/features/display/components/language-control";
import { ThemeControl } from "@/features/display/components/theme-control";
import type { Theme } from "@/features/display/options";
import { SignOutButton } from "@/features/sign-in/components/sign-out-button";
import { ToastProvider } from "@/ui/toast";
import { RailItems, TabItems } from "./nav-items";

type Props = {
  theme: Theme;
  /** How many saved jobs wait in Apply next. */
  waiting: number;
  /** Who is signed in. Every page says so. */
  user: { email: string; role: Role };
  children: ReactNode;
};

/** What every signed-in page sits in: the rail, or on a phone the top bar and the tab bar. */
export function AppShell({ theme, waiting, user, children }: Props) {
  const t = useTranslations("shell");
  return (
    <ToastProvider dismiss={t("dismiss")}>
      <div className="min-h-dvh md:grid md:grid-cols-[calc(72px+env(safe-area-inset-left))_minmax(0,1fr)] xl:grid-cols-[calc(216px+env(safe-area-inset-left))_minmax(0,1fr)]">
        <a
          href="#content"
          className="fixed top-2 left-2 z-30 rounded-control border border-line bg-sheet px-3.5 py-2 font-bold text-ink not-focus:sr-only focus-visible:-outline-offset-4"
        >
          {t("skipToContent")}
        </a>
        <Rail theme={theme} waiting={waiting} user={user} />
        <TopBar user={user} />
        {/* Before the content, as the rail is: by keyboard it would otherwise come after every job. */}
        <nav
          aria-label={t("mainNavigation")}
          className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-sheet pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <TabItems waiting={waiting} />
        </nav>
        <main
          id="content"
          tabIndex={-1}
          className="min-w-0 px-3.5 pt-4 pb-24 outline-none md:pt-[22px] md:pr-[calc(24px+env(safe-area-inset-right))] md:pb-20 md:pl-6"
        >
          {children}
        </main>
      </div>
    </ToastProvider>
  );
}

function Rail({ theme, waiting, user }: Omit<Props, "children">) {
  const t = useTranslations("shell");
  const admin = useTranslations("admin");
  const invites = user.role === "admin" ? admin("invites") : undefined;
  return (
    <div className="on-ink sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto py-5 pr-3 pl-[calc(12px+env(safe-area-inset-left))] md:flex max-xl:items-center">
      {/* On the icon rail it reaches into the padding: "Proprietario" is wider than an icon. */}
      <div className="px-2.5 max-xl:-mx-2.5 max-xl:px-0 max-xl:text-center">
        <p className="font-display text-[21px] leading-tight font-bold tracking-[-0.01em] text-on-rail">
          <span className="max-xl:hidden">{APP_NAME}</span>
          <span className="xl:hidden">{APP_NAME_SHORT}</span>
        </p>
        <WhoIsSignedIn user={user} />
      </div>
      <nav aria-label={t("mainNavigation")} className="xl:w-full">
        <RailItems waiting={waiting} invites={invites} />
      </nav>
      <div className="mt-auto flex flex-col gap-3.5 text-label max-xl:items-center xl:px-2.5">
        <div className="max-xl:hidden">
          <p aria-hidden className="font-semibold">
            {t("activeCv")}
          </p>
          <ActiveCv place="rail" />
        </div>
        <div>
          <p aria-hidden className="mb-1 font-semibold max-xl:hidden">
            {t("language")}
          </p>
          <LanguageControl className="max-xl:flex-col" />
        </div>
        <div>
          <p aria-hidden className="mb-1 font-semibold max-xl:hidden">
            {t("theme")}
          </p>
          <ThemeControl theme={theme} place="rail" className="max-xl:flex-col" />
        </div>
        <SignOutButton place="rail" />
      </div>
    </div>
  );
}

/** The role under the app's name, on every page. The email joins it where the rail is wide enough to read it. */
function WhoIsSignedIn({ user }: Pick<Props, "user">) {
  const t = useTranslations();
  return (
    <p className="text-[11.5px] leading-tight xl:mt-1.5 xl:text-label">
      <span className="font-semibold xl:font-bold xl:text-on-rail">
        {t(`admin.role.${user.role}`)}
      </span>
      <span className="[overflow-wrap:anywhere] max-xl:sr-only xl:block"> {user.email}</span>
    </p>
  );
}

function TopBar({ user }: Pick<Props, "user">) {
  return (
    <header className="on-ink sticky top-0 z-10 flex items-center gap-2.5 px-[max(16px,env(safe-area-inset-left),env(safe-area-inset-right))] py-2.5 md:hidden">
      <div>
        <Wordmark />
        <WhoIsSignedIn user={user} />
      </div>
      <div className="ml-auto flex min-w-0 text-meta">
        <ActiveCv place="bar" />
      </div>
      <LanguageControl />
    </header>
  );
}

function Wordmark() {
  return (
    <p className="font-display text-[19px] leading-tight font-bold tracking-[-0.01em] text-on-rail">
      {APP_NAME}
    </p>
  );
}

/** What a page outside the app sits in: sign-in, and an address that doesn't exist. */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="on-ink flex items-center justify-between gap-2.5 px-[max(16px,env(safe-area-inset-left),env(safe-area-inset-right))] py-2.5">
        <Wordmark />
        <LanguageControl />
      </header>
      <main className="mx-auto max-w-[508px] px-3.5 py-6 md:px-6 md:py-12">
        <div className="rounded-sheet border border-line bg-sheet p-4 md:p-6">{children}</div>
      </main>
    </>
  );
}
