import { dirname, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");

const pathOf = (file) => relative(ROOT, file).replaceAll("\\", "/");

/** The workspace a file belongs to, such as "packages/core". */
const workspaceOf = (file) => pathOf(file).split("/", 2).join("/");

/** The feature module of core a file belongs to, such as "cv". */
const moduleOf = (file) => /^packages\/core\/src\/([^/]+)\//.exec(pathOf(file))?.[1];

const isTest = (file) => /\.(test|spec|e2e)\.tsx?$|\/(testing|e2e)\//.test(pathOf(file));

/** User data and the one module that may touch it: `@jobdash/db/schema/<key>` (ADR 0026). */
const OWNERS = new Map([
  ["account", "account"],
  ["cv", "cv"],
]);

const DATABASE = "Apps never query the database. Put the query in @jobdash/core.";

/** What each workspace may not import, first match wins. */
const REFUSED = {
  "apps/web": [[/^(drizzle-orm|@jobdash\/db\/schema)(\/|$)/, DATABASE]],
  "apps/ingest": [[/^(drizzle-orm|@jobdash\/db\/schema)(\/|$)/, DATABASE]],
  "packages/core": [],
  "packages/db": [[/^@jobdash\/core(\/|$)/, "db never imports core."]],
};
const REFUSED_EVERYWHERE = [
  [/^@jobdash\/(web|ingest)(\/|$)/, "Nothing imports an app."],
  [
    /^@jobdash\/core\/(?!(schemas|testing)$)/,
    "Import from @jobdash/core or @jobdash/core/schemas, never from inside the package.",
  ],
  [
    /^@jobdash\/db(?!\/(client|schema\/[\w-]+)$)/,
    "Import from @jobdash/db/client or one file of @jobdash/db/schema/, never from inside the package.",
  ],
];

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
      if (specifier.startsWith(".")) {
        const target = resolve(dirname(file), specifier);
        if (isTest(file) && pathOf(target).startsWith("testing/")) return undefined;
        return workspaceOf(target) === workspace
          ? undefined
          : "Import another workspace by its @jobdash name, not by path.";
      }
      if (isClient && !isType && !isTest(file) && /^@jobdash\/(?!core\/schemas$)/.test(specifier))
        return "Client code imports only @jobdash/core/schemas and types.";
      if (specifier === "@jobdash/core/testing" && !isTest(file)) return "Only tests import this.";
      const owner = OWNERS.get(/^@jobdash\/db\/schema\/([\w-]+)$/.exec(specifier)?.[1]);
      if (owner && ![owner, "testing"].includes(moduleOf(file)))
        return `Only core's ${owner} module touches these tables. Call it instead.`;
      return [...(REFUSED[workspace] ?? []), ...REFUSED_EVERYWHERE].find(([pattern]) =>
        pattern.test(specifier),
      )?.[1];
    }

    function check(node) {
      const specifier = node.source?.value;
      if (typeof specifier !== "string") return;
      const reason = reasonFor(specifier, (node.importKind ?? node.exportKind) === "type");
      if (reason) context.report({ node, messageId: "refused", data: { reason } });
    }

    return {
      // Drizzle's query shortcut reaches every table without an import.
      "MemberExpression[property.name='query']:matches([object.name='db'], [object.property.name='db'])"(
        node,
      ) {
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
