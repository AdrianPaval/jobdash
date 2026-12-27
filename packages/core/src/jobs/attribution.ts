export type Attribution = { source: string; url: string; rel: string };

/**
 * How each source asks to be named. It is here and not with the adapters, which the web app can't
 * import (ADR 0022).
 */
const SOURCES = new Map([["jobicy", { name: "Jobicy", rel: "nofollow noopener" }]]);

const DEFAULT_REL = "nofollow noopener";

export const sourceName = (sourceKey: string) => SOURCES.get(sourceKey)?.name ?? sourceKey;

export const attributionFor = (sourceKey: string, url: string): Attribution => ({
  source: sourceName(sourceKey),
  url,
  rel: SOURCES.get(sourceKey)?.rel ?? DEFAULT_REL,
});
