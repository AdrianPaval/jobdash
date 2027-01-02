import type { SentCv } from "@jobdash/core";
import { ArrowLeft, Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NextIntlClientProvider, useLocale, useTranslations } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { DownloadPdf } from "@/features/cv/components/download-pdf";
import { ReadingPage } from "@/features/cv/components/reading-page";
import { StaticPage } from "@/features/cv/components/static-page";
import { pdfFileName } from "@/features/cv/file-name";
import { letterFont } from "@/features/cv/letter-font";
import { PRINT_WORDS } from "@/features/cv/print-words";
import { printSaved } from "@/features/cv/read-cv";
import { PageHeader } from "@/features/shell/components/page-header";
import { formatDate } from "@/i18n/format-date";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";
import { SECTION_HEADING } from "@/ui/section-heading";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("applications"))("sentCv") };
}

/** The CV that went with an application, as it was. Only to read. */
export default async function SentCvPage({ params }: PageProps<"/applications/[id]/cv">) {
  await requireSignedIn();
  const actor = await getActor();
  const { id } = await params;
  const found = actor && (await getCore().as(actor).applications.sentCv({ id }));
  if (!found?.ok) notFound();
  const { application, cv } = found.value;
  const { title, company } = application.job ?? application.external;
  const [t, { cvs }] = await Promise.all([getTranslations("applications"), getMessages()]);
  return (
    <NextIntlClientProvider messages={{ cvs }}>
      <div className={`${letterFont.variable} max-w-[1180px]`}>
        <Link
          href={`/applications/${id}`}
          className="mb-1 inline-flex min-h-8 items-center gap-1.5 font-semibold hover:underline phone:min-h-10"
        >
          <ArrowLeft aria-hidden size={16} />
          {t("backToApplication")}
        </Link>
        <PageHeader title={t("sentCv")} />
        <p className="-mt-2 mb-4 [overflow-wrap:anywhere] text-mute">
          <span className="mr-1.5 inline-block rounded-tag border border-dashed border-mute px-1.5 text-tag font-bold">
            {t("readOnly")}
          </span>
          {title} · {company}
          <SentOn day={application.history[0]?.on} />
        </p>
        <SentCvView cv={cv} recordedAt={application.cv?.recordedAt} />
      </div>
    </NextIntlClientProvider>
  );
}

function SentOn({ day }: { day: string | undefined }) {
  const t = useTranslations("applications");
  const locale = useLocale();
  // At noon it is the same day in Rome.
  return day && ` · ${t("sentOn", { date: formatDate(new Date(`${day}T12:00Z`), locale) })}`;
}

function SentCvView({ cv, recordedAt }: { cv: SentCv; recordedAt: Date | undefined }) {
  const t = useTranslations("applications");
  const tCvs = useTranslations("cvs");
  const locale = useLocale();
  const { language, template, skills, current } = cv;
  const words = PRINT_WORDS[language];
  const order = new Map(
    skills.flatMap(({ skillId, rank }) => (rank === null ? [] : [[skillId, { rank }]])),
  );
  const printed = printSaved(cv, order, words);
  const fileName = pdfFileName(printed.fullName, cv.name, language);
  const facts = [
    [t("cvName"), cv.name],
    [t("targetRole"), cv.role ?? "—"],
    [t("language"), language.toUpperCase()],
    [t("skills"), skills.length],
  ] as const;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,820px)_300px]">
      <div className="min-w-0">
        <p className="mb-2.5 flex items-start gap-1.5 text-meta text-mute">
          <Info aria-hidden size={14} className="mt-0.5 flex-none" />
          <span>
            {t("rendered", { template: tCvs(template) })}{" "}
            {recordedAt && t("asRecorded", { date: formatDate(recordedAt, locale) })}
          </span>
        </p>
        {cv.content ? (
          <>
            <div
              lang={language}
              role="group"
              aria-label={t("sentCv")}
              className="rounded-hair border border-line handheld:hidden"
            >
              <StaticPage cv={printed} {...{ template, words }} isToRead />
            </div>
            <div className="hidden handheld:block">
              <ReadingPage cv={printed} {...{ language, words }} />
            </div>
          </>
        ) : (
          <p className="rounded-sheet border border-dashed border-mute bg-sheet px-4 py-3">
            {t("unreadable")}
          </p>
        )}
      </div>
      <aside
        aria-label={t("frozenTitle")}
        className="rounded-sheet border border-line bg-sheet px-[18px] py-4 handheld:order-first"
      >
        {cv.content && (
          <>
            <DownloadPdf cv={printed} {...{ template, language, words, fileName }} />
            <p className="mt-2 mb-4 text-meta text-mute">
              {tCvs("export.fileName")}{" "}
              <code className="font-mono font-semibold [overflow-wrap:anywhere] text-ink">
                {fileName}
              </code>
            </p>
          </>
        )}
        <h2 className={SECTION_HEADING}>{t("frozenTitle")}</h2>
        <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
          {facts.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-mute">{name}</dt>
              <dd className="font-semibold [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3.5 border-t border-line-soft pt-3 text-meta">
          {current ? (
            <Link
              href={`/cvs/${current.id}`}
              className="inline-block min-h-6 font-semibold underline underline-offset-2 [overflow-wrap:anywhere]"
            >
              {t("openCurrent", { name: current.name })}
            </Link>
          ) : (
            <span className="text-mute">{t("originalGone")}</span>
          )}
        </p>
      </aside>
    </div>
  );
}
