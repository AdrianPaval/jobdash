import { MAX_AI_CAP } from "@jobdash/core/schemas";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { AiCaps } from "@/features/ai/components/ai-caps";
import { AiSpending } from "@/features/ai/components/ai-spending";
import { AiSwitch } from "@/features/ai/components/ai-switch";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireOwner } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCore } from "@/server/get-core";

export async function generateMetadata(): Promise<Metadata> {
  await requireOwner();
  return { title: (await getTranslations("ai"))("title") };
}

export default async function AiSettingsPage() {
  await requireOwner();
  const actor = await getActor();
  const overview = actor && (await getCore().as(actor).admin.ai.overview());
  if (!overview?.ok) notFound();
  const { isOn, caps, spent } = overview.value;
  const t = await getTranslations("ai");
  const { ai, errors } = await getMessages();
  return (
    <>
      <PageHeader title={t("title")} />
      <NextIntlClientProvider messages={{ ai, errors }}>
        <div className="flex flex-col gap-4">
          <section
            aria-label={t("ai")}
            className="max-w-[720px] rounded-sheet border border-line bg-sheet px-5 py-4 md:px-[26px]"
          >
            <AiSwitch isOn={isOn} />
            <p className="mt-1 mb-4 max-w-[65ch] text-pretty text-mute">{t("about")}</p>
            <AiSpending spent={spent} caps={caps} />
          </section>
          <AiCaps caps={caps} most={MAX_AI_CAP} />
        </div>
      </NextIntlClientProvider>
    </>
  );
}
