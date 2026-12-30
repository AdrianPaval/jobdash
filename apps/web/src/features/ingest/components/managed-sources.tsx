import type { ManagedSource, ManagedSources } from "@jobdash/core";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { RunTime } from "@/features/sources/components/run-time";
import { SECTION_HEADING } from "@/ui/section-heading";
import { PurgeSource } from "./purge-source";
import { Counts, Outcome, Runs } from "./source-runs";
import { SourceSwitch } from "./source-switch";

const SHEET = "rounded-sheet border border-line bg-sheet";
const WAITING = "waiting-for-permission";

/**
 * Every source with its switch, what it used of today's requests, and its last runs. A company's board
 * is one line that opens to the same, because there can be a hundred of them.
 */
export function ManagedSourceList({ sources: { feeds, ats } }: { sources: ManagedSources }) {
  const t = useTranslations("runs");
  const waiting = feeds.filter(({ needsPermission }) => needsPermission);
  return (
    <>
      <Part title={t("list")} about={t("switchAbout")}>
        {feeds
          .filter(({ needsPermission }) => !needsPermission)
          .map((source) => (
            <section key={source.key} aria-labelledby={`source-${source.key}`} className="mt-4">
              <h3 id={`source-${source.key}`} className="mb-1.5 text-row-title font-bold">
                {source.name}
              </h3>
              <div className={SHEET}>
                <Source source={source} />
              </div>
            </section>
          ))}
      </Part>
      {ats.length > 0 && (
        <Part title={t("boards")} about={t("boardsAbout")}>
          {ats.map(({ key, name, boards }) => (
            <section key={key} aria-labelledby={`source-${key}`} className="mt-4">
              <h3 id={`source-${key}`} className="mb-1.5 text-row-title font-bold">
                {name}
              </h3>
              <ul className={`${SHEET} divide-y divide-line-soft`}>
                {boards.map((board) => (
                  <li key={board.key}>
                    <Board board={board} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </Part>
      )}
      {waiting.length > 0 && (
        <Part title={t("waiting")} about={t("waitingAbout")} aboutId={WAITING}>
          <ul className={`${SHEET} mt-4 max-w-[720px] divide-y divide-line-soft`}>
            {waiting.map((source) => (
              <li key={source.key}>
                <div className="flex justify-between gap-x-4 px-3 py-2.5 max-md:flex-col md:items-center">
                  <h3 className="font-semibold">{source.name}</h3>
                  <SourceSwitch
                    sourceKey={source.key}
                    name={source.name}
                    isOn={false}
                    lockedBy={WAITING}
                  />
                </div>
                {/* Its permission was withdrawn, and we may have to delete what we have. */}
                <Purge source={source} />
              </li>
            ))}
          </ul>
        </Part>
      )}
    </>
  );
}

type PartProps = { title: string; about: string; aboutId?: string; children: ReactNode };
function Part({ title, about, aboutId, children }: PartProps) {
  return (
    <section className="mt-6">
      <h2 className={SECTION_HEADING}>{title}</h2>
      <p id={aboutId} className="mt-1 max-w-[65ch] text-pretty text-mute">
        {about}
      </p>
      {children}
    </section>
  );
}

const purgeNote = (key: string) => `purge-${key}`;

/** Nothing for a source that was never read. */
const Purge = ({ source: { key, name, isStored, isPurging } }: { source: ManagedSource }) =>
  isStored && (
    <PurgeSource sourceKey={key} name={name} isPurging={isPurging} noteId={purgeNote(key)} />
  );

/** How it is doing, its switch, its runs, and the way to purge it. */
function Source({ source }: { source: ManagedSource }) {
  const { key, name, isOn, isRemoved, isPurging, runs } = source;
  const t = useTranslations("runs");
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2.5">
        <State source={source} />
        {/* A company that was taken off the list isn't read, whatever its switch says. */}
        {!isRemoved && (
          <SourceSwitch
            sourceKey={key}
            name={name}
            isOn={isOn}
            {...(isPurging && { lockedBy: purgeNote(key) })}
          />
        )}
      </div>
      <div className="border-t border-line-soft">
        {runs.length > 0 ? (
          <Runs runs={runs} label={t("runsOf", { name })} />
        ) : (
          <p className="px-3 py-2.5 text-mute">{t("never")}</p>
        )}
      </div>
      <Purge source={source} />
    </>
  );
}

/** Such as "878 open jobs · 20 of 200 requests today". */
function State({ source: { openJobs, requests } }: { source: ManagedSource }) {
  const t = useTranslations("runs");
  const { used, perDay } = requests;
  return (
    <p>
      {t("openJobs", { count: openJobs })} ·{" "}
      {perDay === null ? t("requestsOnly", { used }) : t("requests", { used, perDay })}
    </p>
  );
}

/** How the board's last run went. Pressed, it shows everything else. */
function Board({ board }: { board: ManagedSource }) {
  const t = useTranslations("runs");
  const { name, isOn, isRemoved, isPurging, runs } = board;
  const [last] = runs;
  const state = isRemoved ? t("removed") : isOn ? null : t("off");
  const note = isPurging ? t("purging") : state;
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-start gap-2 px-3 py-[7px] hover:bg-hover [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden size={16} className="mt-1 shrink-0 group-open:rotate-90" />
        <span className="min-w-0">
          <span className="font-semibold">{name}</span>
          {note && <span className="text-meta text-mute"> · {note}</span>}
          {last ? (
            <span className="block text-meta">
              <RunTime date={last.startedAt} /> · <Outcome run={last} />
              <Counts run={last} />
            </span>
          ) : (
            <span className="block text-meta text-mute">{t("never")}</span>
          )}
        </span>
      </summary>
      <div className="border-t border-line-soft">
        <Source source={board} />
      </div>
    </details>
  );
}
