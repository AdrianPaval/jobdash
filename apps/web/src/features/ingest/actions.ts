"use server";

import { ok } from "@jobdash/core";
import { ingestPayloadSchema, sourceSwitchSchema } from "@jobdash/core/schemas";
import { z } from "zod";
import { getEnv } from "@/env";
import { defineAction } from "@/server/define-action";

/** Starts a run in the ingest Worker and doesn't wait for it: a run takes minutes. */
export const startRun = defineAction(
  { capability: "source:manage", input: z.undefined() },
  async () => {
    await getEnv().INGEST.create({
      params: ingestPayloadSchema.parse({ kind: "run", trigger: "manual" }),
    });
    return ok(undefined);
  },
);

export const switchSource = defineAction(
  { capability: "source:manage", input: sourceSwitchSchema },
  (core, input) => core.admin.sources.setEnabled(input),
);
