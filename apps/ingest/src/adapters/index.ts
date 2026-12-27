import type { Adapter } from "./adapter";
import { iprogrammatori } from "./iprogrammatori/index";
import { jobicy } from "./jobicy/index";
import { remoteok } from "./remoteok/index";
import { weworkremotely } from "./weworkremotely/index";

/** Every source we read, in no order: they run side by side. */
export const adapters: Adapter[] = [jobicy, remoteok, weworkremotely, iprogrammatori];
