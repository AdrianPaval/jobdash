import type { CloseReason, NormalizedPosting } from "@jobdash/core";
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
  /** For a company's own board. The boards of one system are read one after another. */
  board?: { system: string; company: string };
  limits: {
    requestsPerDay: number;
    /** From the start of one pass to the next. */
    minutesBetweenRuns?: number;
  };
  fetchPage: (cursor: string | null, http: Http) => Promise<Page>;
  /**
   * How many `ok` runs in a row a posting may be missing from before it counts as closed. Null when
   * the source drops open postings from its feed too (ADR 0016).
   */
  closeAfterMissedRuns: number | null;
  /** For a source that says whether a posting is still open. Asked about those the feed left out. */
  checkOpen?: {
    idsPerRequest: number;
    closeReason: CloseReason;
    /** One request. An id the source knows nothing about is in neither list. */
    ask: (sourceIds: string[], http: Http) => Promise<{ closed: string[]; open: string[] }>;
  };
  /** What the source answers outside production, where no run may reach a live one. */
  recorded: (url: URL, now: number) => Response;
};
