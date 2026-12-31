import { atsOf } from "../jobs/attribution";

/**
 * The most requests a source may get in a day (UTC). It is here and not with the adapters, because the
 * owner's page shows it too (ADR 0022).
 */
const REQUESTS_PER_DAY = {
  // A week of jobs is 10 to 20 pages, and a month of open ones up to 30 questions about them. This
  // leaves room for a few runs by hand.
  jobicy: 200,
  remoteok: 10,
  weworkremotely: 30,
  // One request a day, whoever starts the run (ADR 0019), and three more tries if it fails.
  iprogrammatori: 4,
} as const;
/** The same for a company's own board. */
export const BOARD_REQUESTS_PER_DAY = 4;

export const requestsPerDay = (key: keyof typeof REQUESTS_PER_DAY) => REQUESTS_PER_DAY[key];

/** The same for any stored source. Null for one there is no code for any more. */
export const budgetOf = (sourceKey: string): number | null =>
  atsOf(sourceKey)
    ? BOARD_REQUESTS_PER_DAY
    : (new Map<string, number>(Object.entries(REQUESTS_PER_DAY)).get(sourceKey) ?? null);

/**
 * How long after we first saw it we may keep a closed posting, where a source limits that (ADR 0025).
 * There is no adapter for Himalayas yet: its limit is here so that it can't be forgotten.
 */
export const CLOSED_RETENTION_DAYS: Record<string, number> = { himalayas: 100 };

type OnPermission = {
  key: string;
  name: string;
  /** The path of the file that says who allowed what, and when. Null while nobody has. */
  record: string | null;
};
/**
 * The sources whose terms ask for a written permission (ADR 0019). Without its record no run reads one,
 * and it can't be switched on. `scripts/source-permissions.test.ts` checks that the files exist.
 */
export const SOURCES_ON_PERMISSION: OnPermission[] = [
  { key: "adzuna", name: "Adzuna", record: null },
  { key: "4dayweek", name: "4dayweek.io", record: null },
  { key: "remotive", name: "Remotive", record: null },
];

export const needsPermission = (sourceKey: string) =>
  SOURCES_ON_PERMISSION.some(({ key, record }) => key === sourceKey && record === null);
