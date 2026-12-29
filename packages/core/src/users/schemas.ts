import { z } from "zod";
import { invitedRoleSchema } from "../invites/schemas";

/** Which user the owner means. */
export const userTargetSchema = z.object({ id: z.string() });
export const newRoleSchema = userTargetSchema.extend({ role: invitedRoleSchema });
