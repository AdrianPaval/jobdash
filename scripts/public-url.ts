/** Prints the production address, which is written once: APP_URL in apps/web/wrangler.jsonc. */
import { unstable_readConfig as readConfig } from "wrangler";

const { vars } = readConfig({ config: "apps/web/wrangler.jsonc" });
if (typeof vars.APP_URL !== "string") throw new Error("APP_URL is missing in wrangler.jsonc");
console.log(vars.APP_URL);
