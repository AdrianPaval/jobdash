import { EXTERNAL_JOB_LIMITS } from "@jobdash/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { getEnv } from "@/env";
import { ApplyNextList } from "@/features/applications/components/apply-next-list";
import { AddJob } from "@/features/applications/components/external-job";
import { SavingLimits } from "@/features/applications/components/saving";
import { whyNoMatch } from "@/features/jobs/no-cv";
import { DemoLabel, demoKindOf } from "@/features/shell/components/demo-label";
import { EmptyState } from "@/features/shell/components/empty-state";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";
import { getCvChoices } from "@/server/get-cv-choices";
import { getMyCvs } from "@/server/get-my-cvs";
import { getSavedJobs } from "@/server/get-saved-jobs";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("applyNext") };
}

export default async function ApplyNextPage() {
  await requireSignedIn(); // the page and its layout are built side by side
  const actor = await getActor();
  if (!actor) notFound();
  const [list, saved, mine, cvs, t, { applications, applyNext, jobs, errors }] = await Promise.all([
    getCore().as(actor).applications.applyNext(),
    getSavedJobs(),
    getMyCvs(),
    getCvChoices(),
    getTranslations(),
    getMessages(),
  ]);
  if (!list.ok || !saved) notFound();
  const { waiting, gone, cv } = list.value;
  const noCv = whyNoMatch(cv, mine?.cvs.length ?? 0);
  return (
    <NextIntlClientProvider messages={{ applications, applyNext, jobs, errors }}>
      <SavingLimits cap={saved.cap} isDemo={actor.role === "user"}>
        <PageHeader title={t("shell.applyNext")} action={<AddJob limits={EXTERNAL_JOB_LIMITS} />} />
        {noCv?.why === "inactive" && (
          <p className="mb-3">
            {t("jobs.inactive")}{" "}
            <Link
              href={noCv.href}
              className="inline-block py-1 font-semibold underline underline-offset-2"
            >
              {t("shell.chooseCv")}
            </Link>
          </p>
        )}
        <div className="max-w-[1040px]">
          {waiting.length > 0 && (
            <p className="mb-3 text-mute">
              {t("applyNext.hint")} <DemoLabel kind={demoKindOf(getEnv().APP_ENV, actor.role)} />
            </p>
          )}
          {waiting.length === 0 && (
            <div className="mb-6">
              <EmptyState title={t("applyNext.emptyTitle")} text={t("applyNext.empty")} />
            </div>
          )}
          {/* Always there: it puts the focus back after the last job is removed. */}
          <ApplyNextList {...{ waiting, gone, noCv, cvs }} limits={EXTERNAL_JOB_LIMITS} />
        </div>
      </SavingLimits>
    </NextIntlClientProvider>
  );
}
