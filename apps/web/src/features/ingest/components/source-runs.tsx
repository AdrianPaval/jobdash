import type { SourceRuns } from "@jobdash/core";
import { useFormatter, useTranslations } from "next-intl";
import { RunTime } from "@/features/sources/components/run-time";

type Run = SourceRuns["runs"][number];

const COUNTS = ["fetched", "new", "updated", "closed", "reopened", "invalid"] as const;
const HEAD = "border-b border-line px-3 py-2 text-label font-semibold text-mute";
const CELL = "px-3 py-[7px] align-top";

/** The last runs of each source, to read only: a table, or on a phone a list. */
export function RunsBySource({ sources }: { sources: SourceRuns[] }) {
  const t = useTranslations("runs");
  return (
    <section className="mt-6">
      <h2 className="font-display text-[17px] leading-[1.2] font-bold">{t("title")}</h2>
      <p className="mt-1 max-w-[65ch] text-pretty text-mute">
        {t(sources.length > 0 ? "about" : "none")}
      </p>
      {sources.map(({ key, name, runs }) => (
        <section key={key} aria-labelledby={`runs-${key}`} className="mt-4">
          <h3 id={`runs-${key}`} className="mb-1.5 text-row-title font-bold">
            {name}
          </h3>
          <div className="rounded-sheet border border-line bg-sheet">
            <RunTable runs={runs} labelledBy={`runs-${key}`} />
            <ul className="divide-y divide-line-soft md:hidden">
              {runs.map((run) => (
                <li key={run.id} className="p-3">
                  <p className="font-semibold">
                    <RunTime date={run.startedAt} />
                  </p>
                  <Kind run={run} />
                  <p className="text-meta">
                    <Status run={run} />
                  </p>
                  <Counts run={run} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}
    </section>
  );
}

function RunTable({ runs, labelledBy }: { runs: Run[]; labelledBy: string }) {
  const t = useTranslations("runs");
  const format = useFormatter();
  return (
    <table aria-labelledby={labelledBy} className="w-full text-left max-md:hidden">
      <thead>
        <tr>
          <th className={HEAD}>{t("started")}</th>
          <th className={HEAD}>{t("result")}</th>
          {COUNTS.map((name) => (
            <th key={name} className={`${HEAD} text-right`}>
              {t(name)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-line-soft">
        {runs.map((run) => (
          <tr key={run.id}>
            <td className={CELL}>
              <RunTime date={run.startedAt} />
              <Kind run={run} />
            </td>
            <td className={CELL}>
              <Status run={run} />
            </td>
            {COUNTS.map((name) => (
              <td key={name} className={`${CELL} text-right`}>
                {format.number(run[name])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** What started the run, and how long this source took: "Daily · 95 sec". */
function Kind({ run: { trigger, durationMs } }: { run: Run }) {
  const t = useTranslations("runs");
  const seconds = useFormatter().number(Math.round(durationMs / 1000), {
    style: "unit",
    unit: "second",
  });
  return (
    <span className="block text-meta text-mute">
      {t(trigger)} · {seconds}
    </span>
  );
}

/** The result, with the code of what went wrong. The codes are ours, so they aren't translated. */
function Status({ run: { status, problem } }: { run: Run }) {
  const t = useTranslations("runs");
  return (
    <>
      <span className={status === "ok" ? "" : "font-bold"}>{t(`status.${status}`)}</span>
      {problem && <span className="block text-meta text-mute">{problem}</span>}
    </>
  );
}

function Counts({ run }: { run: Run }) {
  const t = useTranslations("runs");
  const format = useFormatter();
  return (
    <p className="text-meta text-mute">
      {COUNTS.map((name) => `${t(name)} ${format.number(run[name])}`).join(" · ")}
    </p>
  );
}
