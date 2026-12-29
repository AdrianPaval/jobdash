import type { JobDetail as Detail, JobList } from "@jobdash/core";
import { ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { ButtonLink } from "@/ui/button";
import type { NoCv } from "../no-cv";
import { NewTag, PostedOn, usePlace } from "./job-facts";
import { MatchDetail } from "./match";
import { SkillChips } from "./skill-chips";
import { SOURCE_LINK, SourceLinks } from "./source-links";

type Props = { job: Detail; cv: JobList["cv"]; noCv: NoCv | null };

/** What the detail panel says about a job, below its title. */
export function JobDetail({ job, cv, noCv }: Props) {
  const t = useTranslations("jobs");
  return (
    <>
      <p className="mt-1.5 text-meta break-words text-mute">
        {[job.company, usePlace(job) || t("noPlace")].join(" · ")}
      </p>
      <p className="text-meta text-mute">
        {t("posted")}: <PostedOn date={job.postedAt} /> {job.isNew && <NewTag />} ·{" "}
        <SourceLinks
          job={job}
          link={({ source, url, rel }) => (
            <a href={url} rel={rel} target="_blank" className={SOURCE_LINK}>
              {source}
              <span className="sr-only"> ({t("newTab")})</span>
            </a>
          )}
        />
      </p>
      <MatchDetail match={job.match} cvName={cv?.name} noCv={noCv} />
      <ButtonLink href={job.applyUrl} rel={job.attribution.rel} target="_blank" className="mt-3.5">
        {t("apply")}
        <span className="sr-only"> ({t("newTab")})</span>
        <ExternalLink aria-hidden size={16} />
      </ButtonLink>
      {job.skills.length > 0 && (
        <>
          <h3 className="mt-[22px] mb-1.5 text-label font-bold">{t("skills")}</h3>
          <SkillChips skills={job.skills} isMatched={job.match !== null} />
        </>
      )}
      <h3 className="mt-[22px] mb-1.5 text-label font-bold">{t("description")}</h3>
      {job.descriptionHtml ? (
        // Sanitised to an allowlist when it was stored (ADR 0016).
        <div className="description" dangerouslySetInnerHTML={{ __html: job.descriptionHtml }} />
      ) : (
        <p className="text-mute">{t("noDescription")}</p>
      )}
    </>
  );
}
