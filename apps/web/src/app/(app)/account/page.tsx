import { DEMO_PERSONA } from "@jobdash/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { SandboxSection } from "@/features/sandbox/components/sandbox-section";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getSandbox } from "@/server/get-sandbox";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shell"))("account") };
}

/** Only a guest has something here until issue 1.12 adds the rest. */
export default async function AccountPage() {
  await requireSignedIn(); // the page and its layout are built side by side
  const [mine, t, { sandbox, errors }] = await Promise.all([
    getSandbox(),
    getTranslations("shell"),
    getMessages(),
  ]);
  if (!mine) notFound();
  return (
    <NextIntlClientProvider messages={{ sandbox, errors }}>
      <PageHeader title={t("account")} />
      <SandboxSection persona={DEMO_PERSONA} sandbox={mine} />
    </NextIntlClientProvider>
  );
}
