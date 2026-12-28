import type { Role } from "../access/index";

/** How many applications each role may keep, saved, closed and sent ones included (ADR 0029). In code like `CV_CAPS`. */
export const APPLICATION_CAPS: Record<Role, number> = { user: 100, member: 1000, admin: 1000 };

/** No list of saved jobs is longer. */
export const MAX_APPLICATIONS = Math.max(...Object.values(APPLICATION_CAPS));
