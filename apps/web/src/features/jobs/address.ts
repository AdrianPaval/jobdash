import type { JobSearch, Scope } from "@jobdash/core";

/** A search and the job that is open beside it, as `/jobs` keeps them in its address. */
export type SearchAddress = JobSearch & { job: number | null };

/** The order each column starts with: the newest jobs, or A to Z. */
export const FIRST_DIRECTION = { posted: "desc", title: "asc", company: "asc" } as const;

export const SCOPES = ["remote-italy", "remote", "italy", "global"] as const;
export const scopeName = ({ remote, italy }: Scope): (typeof SCOPES)[number] =>
  remote ? (italy ? "remote-italy" : "remote") : italy ? "italy" : "global";

/** The address of a search. It always names the scope, so that everyone who opens it sees the same. */
export function addressOf(search: SearchAddress) {
  const { query, sort, direction, page, job } = search;
  const parts = new URLSearchParams();
  if (query) parts.set("q", query);
  parts.set("scope", scopeName(search));
  if (sort !== "posted" || direction !== "desc") {
    parts.set("sort", sort);
    parts.set("dir", direction);
  }
  if (page > 1) parts.set("page", String(page));
  if (job !== null) parts.set("job", String(job));
  return `/jobs?${parts}`;
}

/** The address of another list: from its first page and with no job open, unless told otherwise. */
export const changed = (search: SearchAddress, changes: Partial<SearchAddress>) =>
  addressOf({ ...search, page: 1, job: null, ...changes });
