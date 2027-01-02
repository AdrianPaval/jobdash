import { dirname, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");

const pathOf = (file) => relative(ROOT, file).replaceAll("\\", "/");

/** The workspace a file belongs to, such as "packages/core". */
const workspaceOf = (file) => pathOf(file).split("/", 2).join("/");

/** The feature module of core a file belongs to, such as "cv". */
const moduleOf = (file) => /^packages\/core\/src\/([^/]+)\//.exec(pathOf(file))?.[1];

const isTest = (file) => /\.(test|spec|e2e)\.tsx?$|\/(testing|e2e)\//.test(pathOf(file));

/**
 * The core modules that may touch each file of tables, `@jobdash/db/schema/<key>` (ADR 0026). User
 * data has one owner, except for Better Auth's tables. A file that isn't listed is refused everywhere, so a new one must be added.
 */
const OWNERS = new Map([
  ["account", ["account"]],
  ["ai", ["ai"]],
  ["application", ["applications"]],
  ["auth", ["access", "users"]],
  ["cv", ["cv"]],
  ["ingest", ["health", "ingest", "jobs", "sources"]],
  ["insights", ["ingest", "insights"]],
  ["invites", ["invites"]],
  ["job-fts", ["jobs"]],
  ["jobs", ["ingest", "jobs", "scoring", "skills", "sources"]],
  ["settings", ["ai", "ingest", "skills"]],
  ["skills", ["cv", "ingest", "insights", "jobs", "scoring", "skills"]],
]);

const ONLY_TESTS = "Only tests import this.";
const DATABASE = "Apps never query the database. Put the query in @jobdash/core.";

/** What each workspace may not import, first match wins. */
const REFUSED = {
  "apps/web": [[/^(drizzle-orm|@jobdash\/db\/(schema|seed))(\/|$)/, DATABASE]],
  "apps/ingest": [[/^(drizzle-orm|@jobdash\/db\/(schema|seed))(\/|$)/, DATABASE]],
  "packages/core": [],
  "packages/db": [[/^@jobdash\/core(\/|$)/, "db never imports core."]],
};
const REFUSED_EVERYWHERE = [
  [/^@jobdash\/(web|ingest)(\/|$)/, "Nothing imports an app."],
  [
    /^@jobdash\/core\/(?!(completeness|fit|schemas|testing|years)$)/,
    "Import from @jobdash/core, its schemas, its fit, its completeness or its years, never from inside the package.",
  ],
  [
    /^@jobdash\/db(?!\/(client|seed|schema\/[\w-]+)$)/,
    "Import from @jobdash/db/client or one file of @jobdash/db/schema/, never from inside the package.",
  ],
];

/** `db.query` and `deps.db.query`, read or destructured. */
const QUERY_SHORTCUT = [
  "MemberExpression[property.name='query']:matches([object.name='db'], [object.property.name='db'])",
  "VariableDeclarator:matches([init.name='db'], [init.property.name='db']) > ObjectPattern > Property[key.name='query']",
  "Property[key.name='db'] > ObjectPattern > Property[key.name='query']",
].join(", ");

/** The import and table-ownership rules of ADR 0022, for every form of import: static, dynamic and re-export. */
export const importBoundaries = {
  meta: { type: "problem", schema: [], messages: { refused: "{{reason}}" } },
  create(context) {
    const file = context.filename;
    const workspace = workspaceOf(file);
    const isClient =
      file.replaceAll("\\", "/").includes("/components/") ||
      context.sourceCode.ast.body.some((node) => node.directive === "use client");

    function reasonFor(specifier, isType) {
      const path = specifier.replace(/^@\//, `${ROOT}/apps/web/src/`);
      if (specifier.startsWith(".") || path !== specifier) {
        const target = resolve(dirname(file), path);
        if (!isTest(file) && /\/testing(\/|$)|\.test$/.test(pathOf(target))) return ONLY_TESTS;
        if (isTest(file) && pathOf(target).startsWith("testing/")) return undefined;
        return workspaceOf(target) === workspace
          ? undefined
          : "Import another workspace by its @jobdash name, not by path.";
      }
      if (
        isClient &&
        !isType &&
        !isTest(file) &&
        /^@jobdash\/(?!core\/(completeness|fit|schemas|years)$)/.test(specifier)
      )
        return "Client code imports only @jobdash/core/schemas, its fit, its completeness, its years and types.";
      if (specifier === "@jobdash/core/testing" && !isTest(file)) return ONLY_TESTS;
      const tables = /^@jobdash\/db\/schema\/([\w-]+)$/.exec(specifier)?.[1];
      if (workspace === "packages/core" && tables && moduleOf(file) !== "testing") {
        const owners = OWNERS.get(tables);
        if (!owners) return "Name the module that owns these tables in import-boundaries.mjs.";
        if (!owners.includes(moduleOf(file)))
          return `Only core's ${owners.join(" and ")} touches these tables. Call it instead.`;
      }
      return [...(REFUSED[workspace] ?? []), ...REFUSED_EVERYWHERE].find(([pattern]) =>
        pattern.test(specifier),
      )?.[1];
    }

    function check(node) {
      const { source } = node;
      const specifier =
        source?.type === "TemplateLiteral" ? source.quasis[0].value.cooked : source?.value;
      if (typeof specifier !== "string") return;
      const reason = reasonFor(specifier, (node.importKind ?? node.exportKind) === "type");
      if (reason) context.report({ node, messageId: "refused", data: { reason } });
    }

    return {
      // Drizzle's query shortcut reaches every table without an import.
      [QUERY_SHORTCUT](node) {
        const reason = "Use db.select(), so that lint sees which tables a module touches.";
        if (workspace === "packages/core")
          context.report({ node, messageId: "refused", data: { reason } });
      },
      ImportDeclaration: check,
      ImportExpression: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
    };
  },
};
