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
];
const byKey = new Map(KNOWN_SOURCES.map((source) => [source.key, source]));

export const sourceName = (sourceKey: string) => byKey.get(sourceKey)?.name ?? sourceKey;

export const attributionFor = (sourceKey: string, url: string): Attribution => ({
  source: sourceName(sourceKey),
  url,
  rel: byKey.get(sourceKey)?.rel ?? DEFAULT_REL,
});
