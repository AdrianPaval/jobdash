import { registerHooks } from "node:module";

/**
 * Lets Node load the workspaces' source: relative imports leave out the `.ts` ending, and
 * `server-only` throws outside Next.
 */
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    try {
      return next(specifier, context);
    } catch (error) {
      if (!specifier.startsWith(".")) throw error;
      return next(`${specifier}.ts`, context);
    }
  },
});
