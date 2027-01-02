"use server";

import { aiCapsSchema } from "@jobdash/core/schemas";
import { z } from "zod";
import { defineAction } from "@/server/define-action";

const capability = "ai-settings:manage";

/** Needs a fresh sign-in, because from then on AI can spend money. */
export const switchAiOn = defineAction({ capability, input: z.undefined(), fresh: true }, (core) =>
  core.admin.ai.setOn({ isOn: true }),
);

/** Needs none: stopping must always work at once. */
export const switchAiOff = defineAction({ capability, input: z.undefined() }, (core) =>
  core.admin.ai.setOn({ isOn: false }),
);

export const saveAiCaps = defineAction(
  { capability, input: aiCapsSchema, fresh: true },
  (core, input) => core.admin.ai.setCaps(input),
);
