"use server";

import { ok } from "@jobdash/core";
import { ingestPayloadSchema, purgeSourceSchema, sourceSwitchSchema } from "@jobdash/core/schemas";
import { z } from "zod";
import { getEnv } from "@/env";
import { describeError } from "@/server/auth/safe-log";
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

/** Marks the source, and has the ingest Worker delete what we have from it. */
export const purgeSource = defineAction(
  { capability: "source:manage", input: purgeSourceSchema, fresh: true },
  async (core, input) => {
    const asked = await core.admin.sources.purge(input);
    if (!asked.ok) return asked;
    try {
      await getEnv().INGEST.create({ params: ingestPayloadSchema.parse({ kind: "purge" }) });
    } catch (error) {
      // It is marked, so the next run does it.
      console.error(`The purge didn't start: ${describeError(error)}`);
    }
    return asked;
  },
);
