import type { Deps } from "../create-core";
import { extractSkills } from "./extract-skills";
import { finishSource, unseenPostings } from "./finish-source";
import { prune } from "./prune";
import { purgesToDo, purgeSource } from "./purge-source";
import { finishRun, startRun, takeRequest } from "./runs";
import { savePostings } from "./save-postings";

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
  takeRequest: (input: Input<typeof takeRequest>) => takeRequest(deps, input),
  savePostings: (input: Input<typeof savePostings>) => savePostings(deps, input),
  unseenPostings: (input: Input<typeof unseenPostings>) => unseenPostings(deps, input),
  finishSource: (input: Input<typeof finishSource>) => finishSource(deps, input),
  extractSkills: (input: Input<typeof extractSkills>) => extractSkills(deps, input),
  prune: () => prune(deps),
  finishRun: (runId: number) => finishRun(deps, runId),
  purgesToDo: () => purgesToDo(deps),
  purgeSource: (input: Input<typeof purgeSource>) => purgeSource(deps, input),
});
