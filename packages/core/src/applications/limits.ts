import type { Role } from "../access/index";

/** How many applications each role may keep, saved, closed and sent ones included (ADR 0029). In code like `CV_CAPS`. */
export const APPLICATION_CAPS: Record<Role, number> = { user: 100, member: 1000, admin: 1000 };

/** No list of saved jobs is longer. */
export const MAX_APPLICATIONS = Math.max(...Object.values(APPLICATION_CAPS));

/** An application holds no more moves (ADR 0029). */
export const MAX_MOVES = 50;

/** An application that is still only "applied" after this many days has had no reply (ADR 0029). */
export const NO_REPLY_AFTER_DAYS = 21;

/** Notes on an application. */
export const MAX_NOTES = 5000;

/** What the user says about a job that isn't one of ours (ADR 0029). */
export const EXTERNAL_JOB_LIMITS = { title: 200, company: 200, url: 2000 };

/** What a next step says. */
export const MAX_NEXT_STEP = 80;
