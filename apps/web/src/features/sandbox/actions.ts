"use server";

import { z } from "zod";
import { defineAction } from "@/server/define-action";
import { getLocale } from "@/server/display-settings";

export const loadDemoData = defineAction(
  { capability: "sandbox:reset", input: z.undefined() },
  async (core) => core.sandbox.load({ lang: await getLocale() }),
);

export const resetSandbox = defineAction(
  { capability: "sandbox:reset", input: z.undefined() },
  async (core) => core.sandbox.reset({ lang: await getLocale() }),
);

export const dismissWelcome = defineAction(
  { capability: "sandbox:reset", input: z.undefined() },
  (core) => core.sandbox.dismissWelcome(),
);
