"use server";

import {
  applicationIdSchema,
  markSentSchema,
  newOrderSchema,
  saveJobSchema,
} from "@jobdash/core/schemas";
import { z } from "zod";
import { defineAction } from "@/server/define-action";

export const saveJob = defineAction(
  { capability: "application:manage", input: saveJobSchema },
  (core, job) => core.applications.save(job),
);

export const removeJob = defineAction(
  { capability: "application:manage", input: applicationIdSchema },
  (core, saved) => core.applications.unsave(saved),
);

export const reorderJobs = defineAction(
  { capability: "application:manage", input: newOrderSchema },
  (core, order) => core.applications.reorder(order),
);

export const resortJobs = defineAction(
  { capability: "application:manage", input: z.undefined() },
  (core) => core.applications.resortByMatch(),
);

export const markSent = defineAction(
  { capability: "application:manage", input: markSentSchema },
  (core, sent) => core.applications.markSent(sent),
);

export const undoSent = defineAction(
  { capability: "application:manage", input: applicationIdSchema },
  (core, sent) => core.applications.undoSent(sent),
);
