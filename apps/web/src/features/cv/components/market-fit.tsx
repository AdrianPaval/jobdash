"use client";

import type { MarketFit as Market, MarketSkill, Scope } from "@jobdash/core";
import { fitOf } from "@jobdash/core/fit";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import { ThinMark } from "@/features/insights/components/thin-mark";
import { saveScope } from "@/features/jobs/actions";
import { scopeName } from "@/features/jobs/address";
import { ScopeToggles } from "@/features/jobs/components/scope-toggles";
import { SkillChip } from "@/features/jobs/components/skill-chips";
import { formatDate } from "@/i18n/format-date";
import { Button } from "@/ui/button";
import { SECTION_HEADING } from "@/ui/section-heading";
import type { useMarket } from "../use-market";

/** How many skills each list shows at first. */
const FIRST = 6;

type Props = Pick<ReturnType<typeof useMarket>, "market" | "scope" | "state" | "changeScope"> & {
  /** As the CV is now, saved or not. */
  onCv: ReadonlySet<number>;
  /** The choice of a target role, for when this one gives no figure. */
  rolePicker: ReactNode;
  onRetry: () => void;
};

/** How well the CV covers what the jobs of its target role ask for (ADR 0020), or why there is no figure. */
export function MarketFit(props: Props) {
  const { market, scope, state, changeScope, onCv, rolePicker, onRetry } = props;
  const t = useTranslations("cvs.fit");
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} aria-busy={state === "loading"}>
      <h2 id={titleId} className={`${SECTION_HEADING} mb-2`}>
        {t("title")}
      </h2>
      {market.status !== "no_role" && market.status !== "no_day" && (
        <ScopeToggles
          scope={scope}
          onChange={(filter) => {
            const next = { ...scope, [filter]: !scope[filter] };
            changeScope(next);
            return next;
          }}
        />
      )}
      {state === "failed" ? (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-2.5">
          <p className="font-semibold">{t("failed")}</p>
          <Button size="small" onClick={onRetry}>
            {t("retry")}
          </Button>
        </div>
      ) : (
        <div className={state === "loading" ? "opacity-60" : ""}>
          {market.status === "ok" && <Figure market={market} scope={scope} onCv={onCv} />}
          {market.status === "insufficient" && (
            <TooFew market={market} scope={scope} changeScope={changeScope}>
              {rolePicker}
            </TooFew>
          )}
          {market.status === "no_role" && (
            <>
              <p className="mb-2.5 text-mute">{t("noRole")}</p>
              {rolePicker}
            </>
          )}
          {market.status === "no_day" && <p className="text-mute">{t("noDay")}</p>}
        </div>
      )}
    </section>
  );
}

type FigureProps = {
  market: Extract<Market, { status: "ok" }>;
  scope: Scope;
  onCv: ReadonlySet<number>;
};

function Figure({ market, scope, onCv }: FigureProps) {
  const t = useTranslations("cvs.fit");
  const insights = useTranslations("insights");
  const locale = useLocale();
  const { role, since } = market;
  const skills = market.skills.map((skill) => ({ ...skill, isOnCv: onCv.has(skill.id) }));
  // The core's own function, so that the figure moves with each skill and is the one it will say.
  const fit = fitOf(skills);
  const counted = skills.slice(0, fit.of);
  const jobs = {
    role: role.label[locale === "it" ? "it" : "en"],
    jobs: role.jobs,
    where: insights(`where.${scopeName(scope)}`),
  };
  return (
    <>
      <p role="status" className="mt-3 flex flex-wrap items-baseline gap-x-2.5">
        <span className="font-display text-display font-bold">
          {insights("percent", { share: fit.percent / 100 })}
        </span>
        <span>{insights("fitCovers", { covered: fit.covered, of: fit.of })}</span>
      </p>
      <p className="mt-1 text-meta text-mute">
        {since
          ? t("sampleSince", {
              ...jobs,
              // The days of the numbers are UTC ones. Noon is the same day in Rome.
              day: formatDate(new Date(`${since}T12:00:00Z`), locale),
            })
          : t("sample", jobs)}
      </p>
      <Skills title={insights("gaps")} skills={counted.filter(({ isOnCv }) => !isOnCv)} />
      <Skills title={t("covered")} skills={counted.filter(({ isOnCv }) => isOnCv)} />
      <p className="mt-2.5 text-meta text-mute">{t("shares")}</p>
    </>
  );
}

/** Some of the skills that count, in order of demand, each with the share of jobs that ask for it. */
function Skills({
  title,
  skills,
}: {
  title: string;
  skills: (MarketSkill & { isOnCv: boolean })[];
}) {
  const t = useTranslations("cvs.fit");
  const insights = useTranslations("insights");
  const locale = useLocale() === "it" ? "it" : "en";
  const [showsAll, setShowsAll] = useState(false);
  const id = useId();
  if (skills.length === 0) return null;
  return (
    <div className="mt-3">
      <h3 id={`${id}-title`} className="mb-1 text-meta font-semibold">
        {title} ({skills.length})
      </h3>
      <ul id={id} aria-labelledby={`${id}-title`} className="flex flex-wrap gap-1">
        {skills
          .slice(0, showsAll ? undefined : FIRST)
          .map(({ id: skillId, label, share, isOnCv }) => (
            <SkillChip key={skillId} state={isOnCv ? "onCv" : "missing"}>
              {insights("gap", { skill: label[locale], share })}
            </SkillChip>
          ))}
      </ul>
      {skills.length > FIRST && (
        <button
          type="button"
          aria-expanded={showsAll}
          aria-controls={id}
          onClick={() => {
            setShowsAll(!showsAll);
          }}
          className="mt-1 min-h-6 text-meta font-semibold underline underline-offset-2 phone:min-h-10"
        >
          {showsAll ? t("fewer", { list: title }) : t("all", { list: title, count: skills.length })}
        </button>
      )}
    </div>
  );
}

type TooFewProps = {
  market: Extract<Market, { status: "insufficient" }>;
  scope: Scope;
  changeScope: (scope: Scope) => void;
  children: ReactNode;
};

/** Offers only the scopes that have enough jobs, and another role. */
function TooFew({ market, scope, changeScope, children }: TooFewProps) {
  const t = useTranslations("cvs.fit");
  const insights = useTranslations("insights");
  const locale = useLocale() === "it" ? "it" : "en";
  const { role, minimum, enoughIn } = market;
  return (
    <>
      <div className="mt-3 mb-1.5">
        <ThinMark n={role.jobs} size="figure" />
      </div>
      <p className="font-semibold">
        {insights("thinTitle", {
          role: role.label[locale],
          n: role.jobs,
          where: insights(`where.${scopeName(scope)}`),
        })}
      </p>
      <p className="mt-0.5 mb-3 text-meta text-mute">{t("thin", { minimum })}</p>
      {enoughIn.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {enoughIn.map((other) => (
            <Button
              key={scopeName(other)}
              size="small"
              onClick={() => {
                changeScope(other);
                // As the toggles do it.
                void saveScope(other).catch(() => undefined);
              }}
            >
              {insights(`tryScope.${scopeName(other)}`)}
            </Button>
          ))}
        </div>
      )}
      {children}
    </>
  );
}
