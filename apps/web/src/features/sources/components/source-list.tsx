import type { SourceList as Sources, SourceState } from "@jobdash/core";
import { ExternalLink } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { RunTime } from "./run-time";

const ENTRY = "px-4 py-3.5 md:px-[26px]";

/**
 * Every source, with the link it asks for and what its last run found. The boards of companies stand
 * under the system that hosts them.
 */
export function SourceList({ sources: { feeds, systems } }: { sources: Sources }) {
  const t = useTranslations("sources");
  return (
    <ul className="max-w-[720px] divide-y divide-line-soft rounded-sheet border border-line bg-sheet">
      {feeds.map((source) => (
        <li key={source.key} className={ENTRY}>
          <Credit source={source} />
          <LastRun source={source} />
          <SourceCounts source={source} />
        </li>
      ))}
      {systems.map(({ boards, ...system }) => (
        <li key={system.key} className={ENTRY}>
          <Credit source={system} />
          <p className="text-meta text-mute">{t("boards")}</p>
          <ul className="mt-2.5 divide-y divide-line-soft border-t border-line-soft">
            {boards.map((board) => (
              <li key={board.key} className="py-3 last:pb-0">
                <h3 className="font-semibold">{board.name}</h3>
                <LastRun source={board} />
                <SourceCounts source={board} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function Credit({ source }: { source: Pick<Sources["feeds"][number], "name" | "url" | "rel"> }) {
  const t = useTranslations("jobs");
  return (
    <h2 className="text-row-title font-bold">
      <a
        href={source.url}
        rel={source.rel}
        target="_blank"
        className="inline-flex min-h-6 items-center gap-1.5 underline underline-offset-2"
      >
        {source.name}
        <span className="sr-only"> ({t("newTab")})</span>
        <ExternalLink aria-hidden size={16} />
      </a>
    </h2>
  );
}

function LastRun({ source: { isOn, lastRun } }: { source: SourceState }) {
  const t = useTranslations("sources");
  if (!isOn) return <p className="text-meta text-mute">{t("off")}</p>;
  if (!lastRun) return <p className="text-meta text-mute">{t("never")}</p>;
  return (
    <p className="text-meta text-mute">
      {t("lastRun")} <RunTime date={lastRun.startedAt} /> · {t(`status.${lastRun.status}`)}
    </p>
  );
}

function SourceCounts({ source: { openJobs, lastRun } }: { source: SourceState }) {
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
