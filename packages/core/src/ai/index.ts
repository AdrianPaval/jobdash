import type { z } from "zod";
import { can, type Actor } from "../access/index";
import type { Deps } from "../create-core";
import { fail, ok, type Result } from "../result";
import { generate, type AiTask } from "./generate";
import { readSpending, type AiSpending } from "./ledger";
import type { AiCaps } from "./schemas";
import { readAiSettings, saveCaps, saveSwitch, type AiSettings } from "./settings";

export type { AiTask } from "./generate";
export { exportAiUsage, spendingByUser, type AiSpending, type UserSpending } from "./ledger";
export { AI_MODELS, noModels, type AiModel, type Models } from "./models";

/** For the app's own work, which no user asks for. */
export const createSystemAi = (deps: Deps) => ({
  generate: <Schema extends z.ZodType>(task: AiTask<Schema>, prompt: string) =>
    generate(deps, "system", task, prompt),
});

export type AiOverview = AiSettings & { spent: AiSpending };

/** The owner's switch and limits (ADR 0021). */
export function createAiAdmin({ db, clock }: Deps, actor: Actor) {
  const mayManage = can(actor.role, "ai-settings:manage");
  type Outcome<T = void> = Promise<Result<T, "not_found">>;
  return {
    overview: async (): Outcome<AiOverview> => {
      if (!mayManage) return fail("not_found");
      const [settings, spent] = await Promise.all([
        readAiSettings(db),
        readSpending(db, clock.now()),
      ]);
      return ok({ ...settings, spent });
    },
    /** Off stops every call from the next one on. What is at the provider already is still paid for. */
    setOn: async ({ isOn }: { isOn: boolean }): Outcome => {
      if (!mayManage) return fail("not_found");
      await saveSwitch(db, isOn, clock.now());
      return ok(undefined);
    },
    setCaps: async (caps: AiCaps): Outcome => {
      if (!mayManage) return fail("not_found");
      await saveCaps(db, caps, clock.now());
      return ok(undefined);
    },
  };
}
