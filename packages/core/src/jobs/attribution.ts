export type Attribution = { source: string; url: string; rel: string };

/**
 * How each source asks to be named. It is here and not with the adapters, which the web app can't
 * import (ADR 0022).
 */
const SOURCES = new Map([["jobicy", { name: "Jobicy", rel: "nofollow noopener" }]]);

export function attributionFor(sourceKey: string, url: string): Attribution {
  const { name, rel } = SOURCES.get(sourceKey) ?? { name: sourceKey, rel: "nofollow noopener" };
  return { source: name, url, rel };
}
