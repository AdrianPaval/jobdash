import type { JobRow } from "@jobdash/core";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { NoCv } from "../no-cv";
import { SkillChip } from "./skill-chips";

const LINK = "inline-block py-1 font-semibold text-ink underline underline-offset-2";

/** One width for all, so that the figures line up. */
const FIGURE = "inline-block w-[3.2em] text-right";

type CellProps = { match: JobRow["match"]; noCv: NoCv | null };

/** A job's match in the list, or a dash with the reason. */
export function MatchCell({ match, noCv }: CellProps) {
  const t = useTranslations("jobs");
  if (match && match.percent !== null)
    return (
      <span className={`${FIGURE} font-bold`}>
        <span className="sr-only">{t("match")}: </span>
        {t("percent", { percent: match.percent })}
      </span>
    );
  const reason = noCv ? t(`noCv.${noCv.why}`) : t("unknownMatch");
  return (
    <span title={reason} className={`${FIGURE} text-mute`}>
      <span aria-hidden>—</span>
      <span className="sr-only">{reason}</span>
    </span>
  );
}

/** What the chips of the list mean. Without a CV it says how to get a match, also where nothing hovers. */
export function MatchLegend({ noCv }: { noCv: NoCv | null }) {
  const t = useTranslations("jobs");
  return (
    <div className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-mute">
      {noCv ? (
        <p>
          <Link href={noCv.href} className={LINK}>
            {t(`noCv.${noCv.why}`)}
          </Link>
          {". "}
          {t("noCvLegend")}
        </p>
      ) : (
        <>
          <SkillChip as="span" state="onCv">
            {t("onCv")}
          </SkillChip>
          <SkillChip as="span" state="missing">
            {t("notOnCv")}
          </SkillChip>
        </>
      )}
    </div>
  );
}

type DetailProps = CellProps & { cvName: string | undefined };

/** The match in the detail panel, with how it is worked out. */
export function MatchDetail({ match, noCv, cvName = "" }: DetailProps) {
  const t = useTranslations("jobs");
  if (noCv || !match)
    return (
      <p className="mt-3.5">
        <Link href={noCv?.href ?? "/cvs"} className={LINK}>
          {t(`noCvDetail.${noCv?.why ?? "none"}`)}
        </Link>
      </p>
    );
  const { percent, have, of } = match;
  return (
    <div className="mt-3.5">
      {percent === null ? (
        <p className="text-mute">{t("unknownMatch")}</p>
      ) : (
        <p className="flex flex-wrap items-baseline gap-x-2.5">
          <span className="font-display text-display font-bold">
            {percent}
            <span className="text-[22px]">%</span>
          </span>
          <span className="min-w-0 [overflow-wrap:anywhere]">{t("matchWith", { cv: cvName })}</span>
        </p>
      )}
      {percent !== null && <p className="text-meta">{t("have", { have, of })}</p>}
      <details className="mt-1 text-meta">
        <summary className="w-fit cursor-pointer py-1 font-semibold underline underline-offset-2">
          {t("how.title")}
        </summary>
        <p>{t("how.share")}</p>
        <ul className="my-1.5 list-disc pl-5">
          <li>{t("how.full")}</li>
          <li>{t("how.half")}</li>
          <li>{t("how.quarter")}</li>
        </ul>
        <p>{t("how.rest")}</p>
      </details>
    </div>
  );
}
