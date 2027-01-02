import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { romeDay } from "@/features/applications/calendar";
import { SentList } from "@/features/applications/components/sent-list";
import { EmptyState } from "@/features/shell/components/empty-state";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";
import { getSavedJobs } from "@/server/get-saved-jobs";
import { buttonClass } from "@/ui/button";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("applications") };
}

export default async function ApplicationsPage() {
  await requireSignedIn(); // the page and its layout are built side by side
  const actor = await getActor();
  if (!actor) notFound();
  const [sent, saved, t, shell, { applications }] = await Promise.all([
    getCore().as(actor).applications.list(),
    getSavedJobs(),
    getTranslations("applications"),
    getTranslations("shell"),
    getMessages(),
  ]);
  if (!sent.ok || !saved) notFound();
  const hasSaved = saved.jobs.length > 0 || saved.count > 0;
  return (
    <NextIntlClientProvider messages={{ applications }}>
      <PageHeader title={shell("applications")} />
      {sent.value.length > 0 ? (
        <div className="max-w-[1180px]">
          <p className="mb-3 text-mute">{t("hint")}</p>
          <SentList sent={sent.value} today={romeDay()} />
        </div>
      ) : (
        <EmptyState
          title={t("emptyTitle")}
          text={t("empty")}
          more={
            <ul className="mt-2.5 list-disc space-y-1 pl-[18px]">
              {(["day", "copy", "job"] as const).map((point) => (
                <li key={point}>{t(`emptyPoints.${point}`)}</li>
              ))}
            </ul>
          }
        >
          <Link
            href={hasSaved ? "/apply-next" : "/jobs"}
            className={buttonClass({ variant: "ink" })}
          >
            {t(hasSaved ? "goToApplyNext" : "searchJobs")}
          </Link>
        </EmptyState>
      )}
    </NextIntlClientProvider>
  );
}
