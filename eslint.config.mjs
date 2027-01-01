import js from "@eslint/js";
import next from "@next/eslint-plugin-next";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";
import { defineAction } from "./eslint-rules/define-action.mjs";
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
    "playwright-report/",
    "test-results/",
    "coverage/",
    ".claude/",
    "feed-dumps/",
    "apps/web/vendor/",
  ]),
  js.configs.recommended,
  tseslint.configs.strict,
  tseslint.configs.stylistic,
  { rules: { "@typescript-eslint/consistent-type-definitions": "off", "no-undef": "off" } },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    extends: [next.configs["core-web-vitals"], reactHooks.configs.flat.recommended],
    settings: { next: { rootDir: "apps/web" } },
  },
  {
    files: ["{apps,packages}/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    plugins: {
      jobdash: {
        rules: { "define-action": defineAction, "import-boundaries": importBoundaries },
      },
    },
    rules: { "jobdash/define-action": "error", "jobdash/import-boundaries": "error" },
  },
  {
    files: ["{packages/*,apps/ingest}/src/**/*.test.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[property.name=/InlineSnapshot$/]",
          message: "Vitest 5 can write inline snapshots into the wrong test in workerd (ADR 0024).",
        },
      ],
    },
  },
  prettier,
);
