import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { getEnv } from "@/env";
import { addressOf } from "@/features/insights/address";
import { InsightsToolbar } from "@/features/insights/components/insights-toolbar";
import { Market } from "@/features/insights/components/market";
import { dateOf } from "@/features/insights/dates";
import { readMarketAddress } from "@/features/insights/schemas";
import { scopeName } from "@/features/jobs/address";
import { DemoLabel, demoKindOf } from "@/features/shell/components/demo-label";
import { EmptyState } from "@/features/shell/components/empty-state";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("insights") };
}

export default async function InsightsPage({ searchParams }: PageProps<"/insights">) {
  await requireSignedIn(); // the page and its layout are built side by side
  const actor = await getActor();
  if (!actor) notFound();
  const core = getCore().as(actor);

  const { roleId, scope, span, skillId } = readMarketAddress(await searchParams);
  if (!scope) {
    const saved = await core.account.scope();
    if (!saved.ok) notFound();
    redirect(addressOf({ roleId, span, skillId, ...saved.value }));
  }
  const [found, t, locale, { insights, jobs }] = await Promise.all([
    core.insights.market({
      scope,
      ...(roleId !== null && { roleId }),
      trends: { span, ...(skillId !== null && { skillId }) },
    }),
    getTranslations(),
    getLocale(),
    getMessages(),
  ]);
  if (!found.ok) notFound();
  const data = found.value;
  const market = { ...scope, roleId, span, skillId };
  return (
    <NextIntlClientProvider messages={{ insights, jobs }}>
      <PageHeader title={t("shell.insights")} />
      <div className="max-w-[1040px]">
        {data ? (
          <>
            <InsightsToolbar market={{ ...market, roleId: data.role?.id ?? 0 }} data={data} />
            <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-mute">
              <p role="status">
                {t(`jobs.scopes.${scopeName(scope)}`)}
                {" · "}
                {t("insights.asOf", { day: dateOf(data.asOf, locale) })}
                {data.since && ` · ${t("insights.since", { day: dateOf(data.since, locale) })}`}
              </p>
              <DemoLabel kind={demoKindOf(getEnv().APP_ENV, actor.role)} />
            </div>
            <Market data={data} market={market} />
          </>
        ) : (
          <EmptyState title={t("insights.noneTitle")} text={t("insights.none")} />
        )}
      </div>
    </NextIntlClientProvider>
  );
}
