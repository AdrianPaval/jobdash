import type { JobList as Found } from "@jobdash/core";
import { useFormatter, useTranslations } from "next-intl";
import type { SavedJob, SentJob } from "@/features/applications/components/save-job";
import { DemoLabel, type DemoKind } from "@/features/shell/components/demo-label";
import { EmptyState } from "@/features/shell/components/empty-state";
import { ButtonLink } from "@/ui/button";
import { changed, scopeName, type SearchAddress } from "../address";
import type { NoCv } from "../no-cv";
import { JobList } from "./job-list";
import { MatchLegend } from "./match";
import { Pages } from "./pages";
import { SearchLink } from "./search-navigation";

type Props = {
  search: SearchAddress;
  list: Found;
  /** Why nothing is matched, if nothing is. */
  noCv: NoCv | null;
  saved: Map<number, SavedJob>;
  sent: Map<number, SentJob>;
  /** What to say about the data, if it isn't all real. */
  demo: DemoKind | null;
};

/** What a search found: how many jobs, whether they may be stale, and the list or why there is none. */
export function Results({ search, list, noCv, saved, sent, demo }: Props) {
  const t = useTranslations("jobs");
  const format = useFormatter();
  const { jobs, total, pages, from, to, openJobs, staleSources } = list;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-mute">
        <p role="status">
          {pages > 1 ? t("range", { from, to, total }) : t("count", { total })}
          {" · "}
          {t(`scopes.${scopeName(search)}`)}
        </p>
        {total < openJobs && (
          <SearchLink
            changes={{ query: "", remote: false, italy: false }}
            className="font-semibold text-ink underline underline-offset-2 leading-6"
          >
            {t("seeAll", { total: openJobs })}
          </SearchLink>
        )}
        <DemoLabel kind={demo} />
      </div>
      {staleSources.length > 0 && (
        <p className="mb-3 rounded-sheet border border-line bg-sheet px-3 py-2 text-meta">
          {t("stale", { sources: format.list(staleSources) })}
        </p>
      )}
      {jobs.length > 0 ? (
        <>
          <MatchLegend noCv={noCv} />
          <JobList list={list} search={search} noCv={noCv} saved={saved} sent={sent} />
          <Pages search={search} pages={pages} />
        </>
      ) : openJobs === 0 ? (
        <EmptyState title={t("emptyTitle")} text={t("empty")} />
      ) : (
        <EmptyState title={t("noneTitle")} text={t("none")}>
          {search.query && (
            <ButtonLink href={changed(search, { query: "" })}>{t("clearQuery")}</ButtonLink>
          )}
          {(search.remote || search.italy) && (
            <ButtonLink href={changed(search, { remote: false, italy: false })}>
              {t("lookEverywhere")}
            </ButtonLink>
          )}
        </EmptyState>
      )}
    </>
  );
}
