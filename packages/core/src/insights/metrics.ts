import type { METRICS, SALARY_MARKETS, STAT_SCOPES } from "@jobdash/db/schema/insights";
import type { Scope } from "../account/scope";

export type Metric = (typeof METRICS)[number];
export type StatScope = (typeof STAT_SCOPES)[number];
export type SalaryMarket = (typeof SALARY_MARKETS)[number];

/**
 * Raise a metric's version when its definition changes (ADR 0025). The next run then works out the last 90
 * days again, and the trends mark the day from which the new one counts.
 */
export const METRIC_VERSIONS: Record<Metric, number> = {
  pool_size: 1,
  skill_demand: 1,
  skill_share: 1,
  skill_required_share: 1,
  new_jobs: 1,
  open_jobs: 1,
  salary_p25: 1,
  salary_p50: 1,
  salary_p75: 1,
  salary_disclosed_share: 1,
};

/** The jobs that the numbers of one day are about: those first seen in this many days up to it. */
export const POOL_DAYS = 90;
/** The bucket of a row that holds the sum of a whole week, on its Monday. */
export const WEEK = "week";
/** Only this many skills are stored for each role in each scope. */
export const TOP_SKILLS = 50;
/** The role id of all tech roles together. */
export const ALL_ROLES = 0;

/** What the two toggles say, for each scope that is stored. */
export const SCOPES: Record<StatScope, Scope> = {
  remote: { remote: true, italy: false },
  italy: { remote: false, italy: true },
  global: { remote: false, italy: false },
  remote_italy_ok: { remote: true, italy: true },
};
