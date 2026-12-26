import { registerHooks } from "node:module";

/** Lets Node load the workspaces' source, whose relative imports leave out the `.ts` ending. */
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (!specifier.startsWith(".")) throw error;
      return next(`${specifier}.ts`, context);
    }
  },
});
