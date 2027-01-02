import { CV_LIMITS } from "@jobdash/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { getEnv } from "@/env";
import { CapLine, CapProvider } from "@/features/cv/components/cap-line";
import { CvList } from "@/features/cv/components/cv-list";
import { NewCv } from "@/features/cv/components/new-cv";
import { letterFont } from "@/features/cv/letter-font";
import { DemoLabel, demoKindOf } from "@/features/shell/components/demo-label";
import { EmptyState } from "@/features/shell/components/empty-state";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCapText } from "@/server/get-cap-text";
import { getCore } from "@/server/get-core";
import { getMyCvs } from "@/server/get-my-cvs";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("cvs") };
}

export default async function CvsPage({ searchParams }: PageProps<"/cvs">) {
  await requireSignedIn();
  const actor = await getActor();
  if (!actor) notFound();
  const core = getCore().as(actor);
  const [mine, whole, options, scope, t, { cvs: texts, errors }, params, capText] =
    await Promise.all([
      getMyCvs(),
      core.cv.listWhole(),
      core.skills.options(),
      core.account.scope(),
      getTranslations(),
      getMessages(),
      searchParams,
      getCapText(),
    ]);
  if (!mine || !whole.ok || !options.ok || !scope.ok) notFound();
  const { cvs, cap } = mine;
  const fits = await Promise.all(
    cvs
      .filter(({ role }) => role)
      .map(
        async ({ id }) =>
          [id, await core.scoring.marketFit({ cvId: id, scope: scope.value })] as const,
      ),
  );
  const newCv = (
    <NewCv
      roles={options.value.roles}
      maxName={CV_LIMITS.name}
      startOpen={params.new !== undefined}
    />
  );
  return (
    <NextIntlClientProvider messages={{ cvs: texts, errors }}>
      <CapProvider text={capText} isAsked={params.new !== undefined}>
        <PageHeader title={t("shell.cvs")} />
        {cvs.length === 0 ? (
          <EmptyState title={t("cvs.emptyTitle")} text={t("cvs.empty")}>
            <div className="w-full">
              <p className="font-semibold">{t("cvs.turnsOn")}</p>
              <ul className="mb-2 list-disc pl-5">
                <li>{t("cvs.turnsOnMatch")}</li>
                <li>{t("cvs.turnsOnFit")}</li>
                <li>{t("cvs.turnsOnSort")}</li>
              </ul>
            </div>
            {newCv}
          </EmptyState>
        ) : (
          <>
            <p className="mb-3 text-mute">
              {t("cvs.about")} <DemoLabel kind={demoKindOf(getEnv().APP_ENV, actor.role)} />
            </p>
            <div className="mb-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-2.5">
              <p className="text-meta text-mute">{t("cvs.count", { count: cvs.length, cap })}</p>
              {newCv}
            </div>
            <CapLine />
            <div className={letterFont.variable}>
              <CvList
                cvs={cvs}
                whole={new Map(whole.value.map((one) => [one.id, one]))}
                roles={options.value.roles}
                maxName={CV_LIMITS.name}
                fits={new Map(fits.flatMap(([id, fit]) => (fit.ok ? [[id, fit.value]] : [])))}
                scope={scope.value}
              />
            </div>
          </>
        )}
      </CapProvider>
    </NextIntlClientProvider>
  );
}
