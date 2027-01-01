import type { MarketInsights, MarketSkill } from "@jobdash/core";
import { useLocale, useTranslations } from "next-intl";
import { addressOf as searchFor } from "@/features/jobs/address";
import { ButtonLink } from "@/ui/button";
import type { Market } from "../address";
import { dateOf } from "../dates";
import { ChangeMark } from "./change-mark";
import { Trend, TrendsWait } from "./trend";

type Props = {
  skill: MarketSkill;
  data: Pick<MarketInsights, "trends" | "changes">;
  market: Market;
};

/** What opens under a skill: how the share of jobs asking for it has changed. */
export function SkillTrend({ skill, data: { trends, changes }, market }: Props) {
  const t = useTranslations("insights");
  const locale = useLocale();
  const name = skill.label[locale === "it" ? "it" : "en"];
  const { required } = skill;
  const change = changes?.from === null ? changes.of[skill.id] : undefined;
  const title = t("trendOf", { skill: name });
  const heading = (
    <>
      <h3 className="font-semibold">{title}</h3>
      <p className="text-label text-mute">
        {changes?.from ? (
          t("changeWait", { day: dateOf(changes.from, locale) })
        ) : change?.status === "ok" ? (
          <>
            {t("changeFull")}: <ChangeMark change={change} />
          </>
        ) : (
          t("changeNone")
        )}
        {required.status === "ok" && (
          <> · {t("requiredOf", { share: required.value, n: required.n })}</>
        )}
      </p>
    </>
  );
  return (
    <>
      {trends?.status === "ok" && trends.skill ? (
        <Trend
          trend={trends.skill}
          kind="line"
          title={title}
          heading={heading}
          column={t("askedIn")}
          format={(share) => t("percent", { share })}
          inWords={(share) => t("shareOfJobs", { share })}
        />
      ) : (
        <>
          <div className="mb-3">{heading}</div>
          {trends?.status === "waiting" && <TrendsWait from={trends.from} />}
        </>
      )}
      <ButtonLink
        size="small"
        className="mt-3 max-w-full whitespace-normal"
        href={searchFor({
          ...{ query: name, remote: market.remote, italy: market.italy },
          ...{ sort: null, direction: null, page: 1, job: null },
        })}
      >
        {t("seeJobs", { skill: name })}
      </ButtonLink>
    </>
  );
}
