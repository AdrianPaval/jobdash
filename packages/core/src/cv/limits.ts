import type { Role } from "../access/index";

/**
 * How many CVs each role may keep (ADR 0026). In code until the owner has a page to change caps on
 * (issue #13); `app_setting` is their home from then on.
 */
export const CV_CAPS: Record<Role, number> = { user: 5, member: 20, admin: 50 };

export const MAX_CV_SKILLS = 80;
