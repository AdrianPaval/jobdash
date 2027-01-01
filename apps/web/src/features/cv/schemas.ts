import "server-only"; // Zod stays out of the browser (ADR 0015)
import { cvIdSchema } from "@jobdash/core/schemas";
import { scopeSchema } from "@/features/jobs/schemas";

/** Which CV to compare with the market of its target role, and which jobs count. */
export const marketFitSchema = cvIdSchema.extend({ scope: scopeSchema });
