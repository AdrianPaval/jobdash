import type { D1Migration } from "@cloudflare/vitest-plugin";

/** The bindings `vitest.config.ts` gives the workerd tier. */
declare global {
  namespace Cloudflare {
    interface Env {
      DB: D1Database;
      FILES: R2Bucket;
      TEST_MIGRATIONS: D1Migration[];
    }
  }
}
