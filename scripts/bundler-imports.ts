/**
 * Lets a script import the packages, which are written for a bundler: their imports have no file
 * extension, and those of JSON files don't say so.
 */
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && specifier.endsWith(".json"))
      return { ...next(specifier, context), importAttributes: { type: "json" } };
    try {
      return next(specifier, context);
    } catch (error) {
      if (!specifier.startsWith(".")) throw error;
      return next(`${specifier}.ts`, context);
    }
  },
});
