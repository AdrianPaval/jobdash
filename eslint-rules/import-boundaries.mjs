import { dirname, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");

/** The workspace a file belongs to, such as "packages/core". */
const workspaceOf = (file) => relative(ROOT, file).replaceAll("\\", "/").split("/", 2).join("/");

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
    /^@jobdash\/core\/(?!schemas$)/,
    "Import from @jobdash/core or @jobdash/core/schemas, never from inside the package.",
  ],
  [
    /^@jobdash\/db(?!\/(client|schema)$)/,
    "Import from @jobdash/db/client or @jobdash/db/schema, never from inside the package.",
  ],
];

/** The import rules of ADR 0022, for every form of import: static, dynamic and re-export. */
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
        return workspaceOf(resolve(dirname(file), specifier)) === workspace
          ? undefined
          : "Import another workspace by its @jobdash name, not by path.";
      }
      if (isClient && !isType && /^@jobdash\/(?!core\/schemas$)/.test(specifier))
        return "Client code imports only @jobdash/core/schemas and types.";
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
      ImportDeclaration: check,
      ImportExpression: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
    };
  },
};
