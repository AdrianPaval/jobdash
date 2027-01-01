import type { Trends } from "@jobdash/core";
import { useTranslations } from "next-intl";
import { SECTION_HEADING } from "@/ui/section-heading";
import { Trend, TrendsWait } from "./trend";

/** How many jobs were first seen each week. */
export function NewJobs({ trends, asOf }: { trends: Trends; asOf: string }) {
  const t = useTranslations("insights");
  const heading = (
    <>
      <h2 id="new-jobs" className={SECTION_HEADING}>
        {t("newJobs")}
      </h2>
      <p className="mt-1 max-w-[75ch] text-meta text-mute">{t("newJobsDefinition")}</p>
      {trends.status === "ok" && (
        <p className="mt-1 text-label text-mute">
          {trends.newJobsAverage !== null && (
            <>
              {t.rich("newJobsAverage", {
                average: Math.round(trends.newJobsAverage),
                b: (chunks) => <b className="font-semibold text-ink">{chunks}</b>,
              })}
              {" · "}
            </>
          )}
          {asOf}
        </p>
      )}
    </>
  );
  return (
    <section
      aria-labelledby="new-jobs"
      className="mt-3.5 rounded-sheet border border-line bg-sheet px-3 pt-4 pb-3.5 md:px-[18px]"
    >
      {trends.status === "waiting" ? (
        <>
          <div className="mb-3">{heading}</div>
          <TrendsWait from={trends.from} />
        </>
      ) : (
        <Trend
          trend={trends.newJobs}
          kind="columns"
          title={t("newJobs")}
          heading={heading}
          column={t("newJobs")}
          format={(value) => t("number", { value })}
          inWords={(count) => t("newJobsCount", { count })}
        />
      )}
    </section>
  );
}
