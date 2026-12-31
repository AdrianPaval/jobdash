export type Attribution = { source: string; url: string; rel: string };

const DEFAULT_REL = "nofollow noopener";

/**
 * Every source we read, and how it asks to be named. It is here and not with the adapters, which the
 * web app can't import (ADR 0022).
 */
export const KNOWN_SOURCES = [
  { key: "jobicy", name: "Jobicy", url: "https://jobicy.com", rel: DEFAULT_REL },
  // Its terms ask for a link without `nofollow`, and for its name but not its logo.
  { key: "remoteok", name: "Remote OK", url: "https://remoteok.com", rel: "noopener" },
  {
    key: "weworkremotely",
    name: "We Work Remotely",
    url: "https://weworkremotely.com",
    rel: "noopener",
  },
  // It must be named beside its jobs (ADR 0019).
  {
    key: "iprogrammatori",
    name: "iProgrammatori.it",
    url: "https://www.iprogrammatori.it",
    rel: DEFAULT_REL,
  },
];

/** The applicant tracking systems that host the companies' own boards (ADR 0019). */
export const KNOWN_ATS = [
  { key: "ashby", name: "Ashby", url: "https://www.ashbyhq.com", rel: DEFAULT_REL },
  { key: "greenhouse", name: "Greenhouse", url: "https://www.greenhouse.com", rel: DEFAULT_REL },
  { key: "lever", name: "Lever", url: "https://www.lever.co", rel: DEFAULT_REL },
  { key: "recruitee", name: "Recruitee", url: "https://recruitee.com", rel: DEFAULT_REL },
  { key: "workable", name: "Workable", url: "https://www.workable.com", rel: DEFAULT_REL },
] as const;
const byKey = new Map<string, (typeof KNOWN_SOURCES)[number]>(
  [...KNOWN_SOURCES, ...KNOWN_ATS].map((known) => [known.key, known]),
);

/** The ATS that hosts a board, by the board's key: "ashby" for "ashby:fiordo". Null for a feed. */
export const atsOf = (sourceKey: string) =>
  sourceKey.includes(":") ? (sourceKey.split(":")[0] ?? null) : null;

/** A source as it is stored: only a board has its company there. */
export type NamedSource = { key: string; company: string | null };

/** The company of a board, or its slug until a run has stored the name. */
export const companyOf = ({ key, company }: NamedSource) => company ?? key.replace(/^.*:/, "");

/** Such as "Jobicy", or for a company's own board "Fiordo · via Ashby". */
export function sourceName({ key, company }: NamedSource) {
  const ats = atsOf(key);
  if (!ats) return byKey.get(key)?.name ?? key;
  return `${companyOf({ key, company })} · via ${byKey.get(ats)?.name ?? ats}`;
}

export const attributionFor = (source: NamedSource, url: string): Attribution => ({
  source: sourceName(source),
  url,
  rel: byKey.get(source.key)?.rel ?? DEFAULT_REL,
});
