import js from "@eslint/js";
import next from "@next/eslint-plugin-next";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";
import { importBoundaries } from "./eslint-rules/import-boundaries.mjs";

export default defineConfig(
  globalIgnores([
    "**/node_modules/",
    "**/.next/",
    "**/.open-next/",
    "**/.wrangler/",
    "**/dist/",
    "**/worker-configuration.d.ts",
    "**/next-env.d.ts",
    "docs/",
    "tests/fixtures/",
    ".claude/",
    "feed-dumps/",
  ]),
  js.configs.recommended,
  tseslint.configs.strict,
  tseslint.configs.stylistic,
  { rules: { "@typescript-eslint/consistent-type-definitions": "off", "no-undef": "off" } },
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    extends: [next.configs["core-web-vitals"], reactHooks.configs.flat.recommended],
    settings: { next: { rootDir: "apps/web" } },
  },
  {
    files: ["{apps,packages}/**/*.{ts,tsx}"],
    plugins: { jobdash: { rules: { "import-boundaries": importBoundaries } } },
    rules: { "jobdash/import-boundaries": "error" },
  },
  prettier,
);
