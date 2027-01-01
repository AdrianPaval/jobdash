import type { Deps } from "../create-core";
import {
  aggregate,
  aggregateSalaries,
  aggregateScope,
  closeDay,
  daysToAggregate,
  openDay,
} from "./aggregate";
import { extractSkills } from "./extract-skills";
import { finishSource, unseenPostings } from "./finish-source";
import { prune } from "./prune";
import { purgesToDo, purgeSource } from "./purge-source";
import { rollUpWeek, weeksToRollUp } from "./roll-up";
import { readSalaries } from "./read-salaries";
import { finishRun, startRun, takeRequest } from "./runs";
import { savePostings } from "./save-postings";

export { STAT_SCOPES } from "@jobdash/db/schema/insights";
export { MAX_INVALID_SHARE } from "./finish-source";
export type { CloseReason } from "./lifecycle";
export { eligibleCountriesIn } from "./location";
export { rawFolderOf } from "./raw-files";
export {
  normalizedPostingSchema,
  type Category,
  type NormalizedPosting,
} from "./normalized-posting";

type Input<Operation> = Operation extends (deps: Deps, input: infer T) => unknown ? T : never;

/** Everything the ingest Workflow writes, one call per step. Each call may be repeated safely. */
export const createIngest = (deps: Deps) => ({
  startRun: (input: Input<typeof startRun>) => startRun(deps, input),
  readSalaries: (input: Input<typeof readSalaries>) => readSalaries(deps, input),
  takeRequest: (input: Input<typeof takeRequest>) => takeRequest(deps, input),
  savePostings: (input: Input<typeof savePostings>) => savePostings(deps, input),
  unseenPostings: (input: Input<typeof unseenPostings>) => unseenPostings(deps, input),
  finishSource: (input: Input<typeof finishSource>) => finishSource(deps, input),
  extractSkills: (input: Input<typeof extractSkills>) => extractSkills(deps, input),
  daysToAggregate: () => daysToAggregate(deps),
  openDay: (day: string) => openDay(deps, day),
  aggregateScope: (input: Input<typeof aggregateScope>) => aggregateScope(deps, input),
  aggregateSalaries: (day: string) => aggregateSalaries(deps, day),
  closeDay: (day: string) => closeDay(deps, day),
  /** The five calls above in one, for whoever has no steps. */
  aggregate: (day: string) => aggregate(deps, day),
  weeksToRollUp: () => weeksToRollUp(deps),
  rollUpWeek: (monday: string) => rollUpWeek(deps, monday),
  prune: () => prune(deps),
  finishRun: (runId: number, input?: { isAggregated: boolean }) => finishRun(deps, runId, input),
  purgesToDo: () => purgesToDo(deps),
  purgeSource: (input: Input<typeof purgeSource>) => purgeSource(deps, input),
});
