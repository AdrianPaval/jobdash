import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { APP_NAME } from "@/brand";
import { formatDate } from "@/i18n/format-date";
import { DismissWelcome, LoadDemoData } from "./sandbox-button";

const SHEET = "mb-4 max-w-[720px] rounded-sheet border border-line bg-sheet px-4 py-3.5 md:px-5";
const TITLE = "mb-1.5 font-display text-[17px] leading-[1.2] font-bold";
const LINK = "inline-flex min-h-6 items-center font-semibold underline underline-offset-2";

type Props = {
  persona: string;
  deletesOn: Date;
  /** Whether the jobs are fictional, as everywhere but in production. */
  hasSampleJobs: boolean;
};

/** What a guest reads on their first visit, until they dismiss it (ADR 0023). */
export function WelcomeNote({ persona, deletesOn, hasSampleJobs }: Props) {
  const t = useTranslations();
  const date = formatDate(deletesOn, useLocale());
  return (
    <section aria-labelledby="welcome" className={SHEET}>
      <h2 id="welcome" className={TITLE}>
        {t("sandbox.welcomeTitle")}
      </h2>
      <div className="flex max-w-[65ch] flex-col gap-1 text-pretty">
        <p>{t("sandbox.welcomeApp", { app: APP_NAME })}</p>
        <p>{t(hasSampleJobs ? "sandbox.welcomeSamples" : "sandbox.welcomeJobs")}</p>
        <p>{t("sandbox.welcomePersona", { persona })}</p>
        <p>{t("sandbox.deletesOn", { date })}</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <DismissWelcome />
        <Link href="/sources" className={LINK}>
          {t("shell.sources")}
        </Link>
        <Link href="/account" className={LINK}>
          {t("shell.account")}
        </Link>
      </div>
    </section>
  );
}

/** What Search says instead when the demo data never arrived. */
export function MissingDemoData() {
  const t = useTranslations("sandbox");
  return (
    <section aria-labelledby="no-demo-data" className={SHEET}>
      <h2 id="no-demo-data" className={TITLE}>
        {t("missingTitle")}
      </h2>
      <p className="mb-3 max-w-[65ch] text-pretty">{t("missing")}</p>
      <LoadDemoData />
    </section>
  );
}
