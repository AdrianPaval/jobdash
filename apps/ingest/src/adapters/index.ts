import type { Adapter } from "./adapter";
import { jobicy } from "./jobicy/index";

/** Every source we read, in no order: they run side by side. */
export const adapters: Adapter[] = [jobicy];
