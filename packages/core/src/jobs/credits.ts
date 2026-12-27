export type Credit = { source: string; url: string; rel: string };

/**
 * How each source asks to be named. It is here and not with the adapters, which the web app can't
 * import (ADR 0022).
 */
const SOURCES = new Map([["jobicy", { name: "Jobicy", rel: "nofollow noopener" }]]);

export function creditFor(sourceKey: string, url: string): Credit {
  const { name, rel } = SOURCES.get(sourceKey) ?? { name: sourceKey, rel: "nofollow noopener" };
  return { source: name, url, rel };
}
