import { CV_LIMITS } from "@jobdash/core";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { cache } from "react";
import { readMarketFit, saveCv } from "@/features/cv/actions";
import { CapLine, CapProvider } from "@/features/cv/components/cap-line";
import { ClonedFrom } from "@/features/cv/components/cloned-from";
import { CvEditor } from "@/features/cv/components/cv-editor";
import { CvTags } from "@/features/cv/components/cv-tags";
import { DamagedCv } from "@/features/cv/components/damaged-cv";
import { DeleteCv } from "@/features/cv/components/delete-cv";
import { MakeActive } from "@/features/cv/components/make-active";
import { letterFont } from "@/features/cv/letter-font";
import { PRINT_WORDS } from "@/features/cv/print-words";
import { PageHeader } from "@/features/shell/components/page-header";
import { requireSignedIn } from "@/server/auth/get-auth";
import { getActor } from "@/server/get-actor";
import { getCapText } from "@/server/get-cap-text";
import { getCore } from "@/server/get-core";

/** For the page and its title. */
const getCv = cache(async (id: string) => {
  const actor = await getActor();
  const found = actor && (await getCore().as(actor).cv.get({ id }));
  return found?.ok ? found.value : null;
});

export async function generateMetadata({ params }: PageProps<"/cvs/[id]">): Promise<Metadata> {
  const cv = await getCv((await params).id);
  return { title: cv?.name ?? (await getTranslations("shell"))("cvs") };
}

export default async function CvPage({ params, searchParams }: PageProps<"/cvs/[id]">) {
  await requireSignedIn();
  const actor = await getActor();
  if (!actor) notFound();
  const core = getCore().as(actor);
  const cvId = (await params).id;
  const readMarket = async () => {
    const saved = await core.account.scope();
    if (!saved.ok) return null;
    const found = await core.scoring.marketFit({ cvId, scope: saved.value });
    return found.ok ? { market: found.value, scope: saved.value } : null;
  };
  const [cv, options, market, t, { cvs: texts, errors, insights, jobs }, { start }, capText] =
    await Promise.all([
      getCv(cvId),
      core.skills.options(),
      readMarket(),
      getTranslations("cvs"),
      getMessages(),
      searchParams,
      getCapText(),
    ]);
  if (!cv || !options.ok || !market) notFound();
  const { id, name, language, isActive, damaged } = cv;
  return (
    <NextIntlClientProvider messages={{ cvs: texts, errors, insights, jobs }}>
      <div className={`${letterFont.variable} contents`}>
        <CapProvider text={capText}>
          <CvEditor
            key={id}
            cv={cv}
            skills={options.value.skills}
            roles={options.value.roles}
            limits={CV_LIMITS}
            words={PRINT_WORDS}
            save={saveCv}
            {...market}
            readMarket={readMarketFit}
            startWithSkills={start === "skills"}
            repair={
              damaged && (
                <DamagedCv
                  {...{ name, language, damaged }}
                  skills={options.value.skills}
                  remove={<DeleteCv id={id} name={name} isOnItsPage />}
                />
              )
            }
          >
            <Link
              href="/cvs"
              className="mb-1 inline-flex min-h-8 items-center gap-1.5 font-semibold hover:underline phone:min-h-10"
            >
              <ArrowLeft aria-hidden size={16} />
              {t("all")}
            </Link>
            <PageHeader title={name} />
            <div className="mb-1 flex min-h-8 flex-wrap items-center gap-2">
              <CvTags language={language} isActive={isActive} isDamaged={damaged !== undefined} />
              {!isActive && <MakeActive id={id} name={name} done={t("nowActive", { name })} />}
              <ClonedFrom source={cv.clonedFrom} />
            </div>
            <CapLine />
          </CvEditor>
        </CapProvider>
      </div>
    </NextIntlClientProvider>
  );
}
