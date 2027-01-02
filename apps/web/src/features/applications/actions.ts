"use server";

import {
  applicationIdSchema,
  editHistorySchema,
  externalChangesSchema,
  markSentSchema,
  moveSchema,
  newExternalSchema,
  newOrderSchema,
  nextStepSchema,
  notesSchema,
  removeJobSchema,
  saveJobSchema,
  sentCvSchema,
  undoMoveSchema,
} from "@jobdash/core/schemas";
import { z } from "zod";
import { defineAction } from "@/server/define-action";

export const saveJob = defineAction(
  { capability: "application:manage", input: saveJobSchema },
  (core, job) => core.applications.save(job),
);

export const addExternal = defineAction(
  { capability: "application:manage", input: newExternalSchema },
  (core, job) => core.applications.addExternal(job),
);

export const updateExternal = defineAction(
  { capability: "application:manage", input: externalChangesSchema },
  (core, changed) => core.applications.updateExternal(changed),
);

export const removeJob = defineAction(
  { capability: "application:manage", input: removeJobSchema },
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

export const moveOn = defineAction(
  { capability: "application:manage", input: moveSchema },
  (core, move) => core.applications.move(move),
);

export const undoMove = defineAction(
  { capability: "application:manage", input: undoMoveSchema },
  (core, move) => core.applications.undoMove(move),
);

export const editHistory = defineAction(
  { capability: "application:manage", input: editHistorySchema },
  (core, edited) => core.applications.editHistory(edited),
);

export const setNextStep = defineAction(
  { capability: "application:manage", input: nextStepSchema },
  (core, planned) => core.applications.setNextStep(planned),
);

export const setNotes = defineAction(
  { capability: "application:manage", input: notesSchema },
  (core, changed) => core.applications.setNotes(changed),
);

export const changeSentCv = defineAction(
  { capability: "application:manage", input: sentCvSchema },
  (core, changed) => core.applications.changeSentCv(changed),
);

export const deleteApplication = defineAction(
  { capability: "application:manage", input: applicationIdSchema },
  (core, sent) => core.applications.delete(sent),
);
