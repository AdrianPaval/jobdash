"use server";

import { z } from "zod";
import { defineAction } from "@/server/define-action";

export const loadDemoData = defineAction(
  { capability: "sandbox:reset", input: z.undefined() },
  (core) => core.sandbox.load(),
);

export const resetSandbox = defineAction(
  { capability: "sandbox:reset", input: z.undefined() },
  (core) => core.sandbox.reset(),
);

export const dismissWelcome = defineAction(
  { capability: "sandbox:reset", input: z.undefined() },
  (core) => core.sandbox.dismissWelcome(),
);
