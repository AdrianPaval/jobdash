import js from "@eslint/js";
import next from "@next/eslint-plugin-next";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

/** Import rules (ADR 0022). The `exports` maps stop deep imports at build time; lint explains why. */
const DEEP_IMPORTS = [
  {
    regex: "^@jobdash/core/(?!schemas$)",
    message: "Import from @jobdash/core or @jobdash/core/schemas, never from inside the package.",
  },
  {
    regex: "^@jobdash/db(?!/(client|schema)$)",
    message: "Import from @jobdash/db/client or @jobdash/db/schema, never from inside the package.",
  },
  {
    regex: "^\\.{1,2}/(.*/)?(packages|apps)/",
    message: "Import another workspace by its @jobdash name, not by path.",
  },
];
const NO_DATABASE = {
  regex: "^(drizzle-orm|@jobdash/db/schema)(/|$)",
  message: "Apps never query the database. Put the query in @jobdash/core.",
};
const NO_APPS = {
  regex: "^@jobdash/(web|ingest)(/|$)",
  message: "Packages never import an app.",
};
const NO_CORE = { regex: "^@jobdash/core(/|$)", message: "db never imports core." };

const restrictImports = (...patterns) => ({
  "no-restricted-imports": ["error", { patterns: [...DEEP_IMPORTS, ...patterns] }],
});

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
  { files: ["apps/**/*.{ts,tsx}"], rules: restrictImports(NO_DATABASE, NO_APPS) },
  { files: ["packages/core/**/*.ts"], rules: restrictImports(NO_APPS) },
  { files: ["packages/db/**/*.ts"], rules: restrictImports(NO_APPS, NO_CORE) },
  prettier,
);
