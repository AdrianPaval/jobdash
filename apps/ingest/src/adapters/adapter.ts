import type { NormalizedPosting } from "@jobdash/core";
import type { Http } from "../http";

export type Page = {
  postings: NormalizedPosting[];
  /** Items we can't read. Too many of them mean that the source has changed. */
  invalid: number;
  /** Readable items outside the category allowlist. They are never stored. */
  skipped: number;
  /** Where the next page starts, or null after the last one. */
  next: string | null;
};

/** The code for one source. What differs between sources is in here and nowhere else. */
export type Adapter = {
  key: string;
  limits: {
    requestsPerDay: number;
    /** From the start of one pass to the next. */
    minutesBetweenRuns?: number;
  };
  fetchPage: (cursor: string | null, http: Http) => Promise<Page>;
  /** What the source answers outside production, where no run may reach a live one. */
  recorded: (url: URL, now: number) => unknown;
};
