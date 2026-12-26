import { dirname, resolve } from "node:path";

const BUILDER = resolve(import.meta.dirname, "../apps/web/src/server/define-action");

const isServerDirective = (node) => node.directive === "use server";
const TYPES = new Set(["TSTypeAliasDeclaration", "TSInterfaceDeclaration"]);

/** Every Server Function is built with `defineAction` (ADR 0022), in every shape Next.js 16 accepts. */
export const defineAction = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      unbuilt:
        "Export only `const name = defineAction(...)`: anyone can call a Server Function, so it must check who asks.",
      inline:
        "Move this Server Function to the feature's actions.ts and build it with defineAction.",
    },
  },
  create(context) {
    const program = context.sourceCode.ast;

    function checkInline(node) {
      if (node.body.type === "BlockStatement" && node.body.body.some(isServerDirective))
        context.report({ node, messageId: "inline" });
    }
    const inlineChecks = {
      FunctionDeclaration: checkInline,
      FunctionExpression: checkInline,
      ArrowFunctionExpression: checkInline,
    };
    if (!program.body.some(isServerDirective)) return inlineChecks;

    const isBuilder = (specifier) =>
      specifier === "@/server/define-action" ||
      (specifier.startsWith(".") && resolve(dirname(context.filename), specifier) === BUILDER);
    /** The local names of the real defineAction. */
    const builders = new Set(
      program.body
        .filter((node) => node.type === "ImportDeclaration" && isBuilder(node.source.value))
        .flatMap((node) => node.specifiers)
        .filter((specifier) => specifier.imported?.name === "defineAction")
        .map((specifier) => specifier.local.name),
    );
    const isBuilt = ({ id, init }) =>
      id.type === "Identifier" &&
      init?.type === "CallExpression" &&
      init.callee.type === "Identifier" &&
      builders.has(init.callee.name);
    /** The names of the constants built with it. */
    const actions = new Set(
      program.body
        .map((node) => (node.type === "ExportNamedDeclaration" ? node.declaration : node))
        .filter((node) => node?.type === "VariableDeclaration" && node.kind === "const")
        .flatMap((node) => node.declarations)
        .filter(isBuilt)
        .map(({ id }) => id.name),
    );
    const isAction = (node) => node.type === "Identifier" && actions.has(node.name);

    function exportsOnlyActions({ declaration, source, specifiers }) {
      if (declaration) {
        return (
          declaration.type === "VariableDeclaration" &&
          declaration.declarations.every(({ id }) => isAction(id))
        );
      }
      return specifiers.every(
        ({ exportKind, local }) => exportKind === "type" || (!source && isAction(local)),
      );
    }

    return {
      ...inlineChecks,
      ExportNamedDeclaration(node) {
        if (node.exportKind === "type" || TYPES.has(node.declaration?.type)) return;
        if (!exportsOnlyActions(node)) context.report({ node, messageId: "unbuilt" });
      },
      ExportDefaultDeclaration(node) {
        if (!isAction(node.declaration)) context.report({ node, messageId: "unbuilt" });
      },
      ExportAllDeclaration(node) {
        if (node.exportKind !== "type") context.report({ node, messageId: "unbuilt" });
      },
    };
  },
};
