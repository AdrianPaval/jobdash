import type { MarketInsights } from "@jobdash/core";
import { Info } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { scopeName } from "@/features/jobs/address";
import { EmptyState } from "@/features/shell/components/empty-state";
import { ButtonLink } from "@/ui/button";
import { SECTION_HEADING } from "@/ui/section-heading";
import { addressOf, type Market as Address } from "../address";
import { dateOf } from "../dates";
import { MarketFitCard } from "./market-fit-card";
import { NewJobs } from "./new-jobs";
import { Salaries } from "./salaries";
import { SkillTable } from "./skill-table";
import { SkillTrend } from "./skill-trend";
import { ThinMark } from "./thin-mark";

type Props = { data: MarketInsights; market: Address };

/** What one role's jobs ask for: a sentence, its skills, then how many there are each week. Or why there is nothing to show. */
export function Market({ data, market }: Props) {
  const t = useTranslations("insights");
  const locale = useLocale();
  if (data.pool.status === "insufficient")
    return (
      <>
        <TooFew data={data} market={market} />
        <Salaries data={data} />
      </>
    );

  const role = data.role?.label[locale === "it" ? "it" : "en"] ?? t("allRoles");
  const said = {
    role,
    jobs: data.pool.n,
    where: t(`where.${scopeName(market)}`),
    b: (chunks: React.ReactNode) => <b className="font-bold">{chunks}</b>,
  };
  const day = data.since && dateOf(data.since, locale);
  const { cv, fit } = data;
  const open = data.skills.find(({ id }) => id === market.skillId);
  return (
    <>
      <p className="max-w-[58ch] font-display text-[21px] leading-[1.35] font-semibold text-pretty">
        {day ? t.rich("headlineSince", { ...said, day }) : t.rich("headline", said)}
        {fit && <> {t.rich("covers", { share: fit.percent / 100, b: said.b })}</>}
      </p>
      <p className="mt-1 mb-5 max-w-[75ch] text-meta text-mute">
        {t("poolDefinition")}
        {!cv?.targetRoleId && (
          <>
            {" "}
            <Link
              href={cv ? `/cvs/${cv.cvId}` : "/cvs"}
              className="inline-block py-1 font-semibold text-ink underline underline-offset-2"
            >
              {t("noTarget")}
            </Link>
          </>
        )}
      </p>
      {cv && fit && <MarketFitCard cv={cv} fit={fit} skills={data.skills} />}
      <section
        aria-labelledby="skills"
        className="rounded-sheet border border-line bg-sheet px-3 pt-4 pb-3.5 md:px-[18px]"
      >
        <h2 id="skills" className={SECTION_HEADING}>
          {t("skills")}
        </h2>
        <p className="mt-1 max-w-[75ch] text-meta text-mute">
          {t(data.isRequiredKnown ? "definitionRequired" : "definition")}
        </p>
        <p className="mt-1 mb-3.5 text-label text-mute">
          {day ? t("windowSince", { day }) : t("window")} · {t("jobs")}{" "}
          <b className="font-semibold text-ink">{t("number", { value: data.pool.n })}</b> ·{" "}
          {t("asOf", { day: dateOf(data.asOf, locale) })}
        </p>
        <SkillTable
          // Another role or scope starts folded again.
          key={`${data.role?.id ?? 0} ${scopeName(market)}`}
          title={t("skills")}
          skills={data.skills}
          counted={fit?.of}
          isRequiredKnown={data.isRequiredKnown}
          changes={data.changes}
          market={{ ...market, roleId: data.role?.id ?? 0, skillId: open?.id ?? null }}
          trend={open && <SkillTrend skill={open} data={data} market={market} />}
        />
        {!data.isRequiredKnown && (
          <p className="mt-3.5 flex max-w-[75ch] gap-2 text-meta text-mute">
            <Info aria-hidden size={16} className="mt-px flex-none" />
            {t("requiredUnknown")}
          </p>
        )}
      </section>
      {data.trends && (
        <NewJobs trends={data.trends} asOf={t("asOf", { day: dateOf(data.asOf, locale) })} />
      )}
      <Salaries data={data} />
    </>
  );
}

/** The buttons lead only to where there are enough jobs, and to all the roles. */
function TooFew({ data, market }: Props) {
  const t = useTranslations("insights");
  const locale = useLocale() === "it" ? "it" : "en";
  const { role, pool, minimum, enoughIn } = data;
  const id = role?.id ?? 0;
  const { remote, italy, span } = market;
  return (
    <EmptyState
      mark={<ThinMark n={pool.n} size="figure" />}
      title={t("thinTitle", {
        role: role?.label[locale] ?? t("allRoles"),
        n: pool.n,
        where: t(`where.${scopeName(market)}`),
      })}
      text={t("thin", { minimum })}
    >
      {enoughIn.map((other) => (
        <ButtonLink
          key={scopeName(other)}
          href={addressOf({ ...other, ...(span && { span }), roleId: id })}
        >
          {t(`tryScope.${scopeName(other)}`)}
        </ButtonLink>
      ))}
      {role && (
        <ButtonLink href={addressOf({ remote, italy, ...(span && { span }), roleId: 0 })}>
          {t("allRoles")}
        </ButtonLink>
      )}
    </EmptyState>
  );
}
