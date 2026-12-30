import { z } from "zod";

/** Typed by hand, so that nobody deletes their account by a wrong click. */
export const deleteAccountSchema = z.object({ email: z.string().trim().min(1).max(254) });
