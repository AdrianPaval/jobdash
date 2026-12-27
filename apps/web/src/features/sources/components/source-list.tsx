import type { SourceSummary } from "@jobdash/core";
import { ExternalLink } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { RunTime } from "./run-time";

/** Every source, with the link it asks for and what its last run found. */
export function SourceList({ sources }: { sources: SourceSummary[] }) {
  const t = useTranslations();
  return (
    <ul className="max-w-[720px] divide-y divide-line-soft rounded-sheet border border-line bg-sheet">
      {sources.map((source) => (
        <li key={source.key} className="px-4 py-3.5 md:px-[26px]">
          <h2 className="text-row-title font-bold">
            <a
              href={source.url}
              rel={source.rel}
              target="_blank"
              className="inline-flex min-h-6 items-center gap-1.5 underline underline-offset-2"
            >
              {source.name}
              <span className="sr-only"> ({t("jobs.newTab")})</span>
              <ExternalLink aria-hidden size={16} />
            </a>
          </h2>
          <SourceState source={source} />
          <SourceCounts source={source} />
        </li>
      ))}
    </ul>
  );
}

function SourceState({ source: { isOn, lastRun } }: { source: SourceSummary }) {
  const t = useTranslations("sources");
  if (!isOn) return <p className="text-meta text-mute">{t("off")}</p>;
  if (!lastRun) return <p className="text-meta text-mute">{t("never")}</p>;
  return (
    <p className="text-meta text-mute">
      {t("lastRun")} <RunTime date={lastRun.startedAt} /> · {t(`status.${lastRun.status}`)}
    </p>
  );
}

function SourceCounts({ source: { openJobs, lastRun } }: { source: SourceSummary }) {
  const t = useTranslations("sources");
  const format = useFormatter();
  const counts = {
    openJobs,
    ...(lastRun && { fetched: lastRun.fetched, new: lastRun.new, closed: lastRun.closed }),
  };
  return (
    <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 md:grid-cols-4">
      {Object.entries(counts).map(([name, value]) => (
        <div key={name}>
          <dt className="text-label font-semibold text-mute">
            {t(`counts.${name as keyof typeof counts}`)}
          </dt>
          <dd>{format.number(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
