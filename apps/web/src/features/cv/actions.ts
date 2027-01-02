"use server";

import { cvChangesSchema, cvCopySchema, cvIdSchema, newCvSchema } from "@jobdash/core/schemas";
import { defineAction } from "@/server/define-action";
import { marketFitSchema } from "./schemas";

export const createCv = defineAction({ capability: "cv:manage", input: newCvSchema }, (core, cv) =>
  core.cv.create(cv),
);

export const duplicateCv = defineAction(
  { capability: "cv:clone", input: cvCopySchema },
  (core, copy) => core.cv.clone(copy),
);

export const saveCv = defineAction(
  { capability: "cv:manage", input: cvChangesSchema },
  (core, changes) => core.cv.update(changes),
);

export const deleteCv = defineAction({ capability: "cv:manage", input: cvIdSchema }, (core, cv) =>
  core.cv.delete(cv),
);

export const makeCvActive = defineAction(
  { capability: "cv:manage", input: cvIdSchema },
  (core, cv) => core.cv.setActive(cv),
);

/** Reads only. For another role or scope while the CV's page is open. */
export const readMarketFit = defineAction(
  { capability: "cv:manage", input: marketFitSchema },
  (core, { id, scope }) => core.scoring.marketFit({ cvId: id, scope }),
);
