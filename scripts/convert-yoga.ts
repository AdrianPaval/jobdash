/**
 * Writes `apps/web/vendor/yoga`: the layout engine of the CV's PDF, as plain JavaScript. The package
 * holds it as WebAssembly, which our Content Security Policy blocks (ADR 0026). Run it by hand after
 * an update of `@react-pdf/renderer` that brings another Yoga: `node scripts/convert-yoga.ts`.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readYoga, VENDOR } from "./yoga.ts";

const { version, hash, wasm, loader, files } = readYoga();
const note = `// Made by scripts/convert-yoga.ts from yoga-layout ${version} (MIT, Copyright (c) Facebook, Inc. and its affiliates). Don't edit.\n`;
const write = (name: string, content: string) => {
  writeFileSync(join(VENDOR, name), note + content);
};
/** Fails when a new version of a tool writes something else than what is replaced here. */
function replace(text: string, from: RegExp | string, to: string) {
  const changed = text.replaceAll(from, () => to);
  if (changed === text) throw new Error(`Nothing to replace: ${String(from)}`);
  return changed;
}

mkdirSync(VENDOR, { recursive: true });
const folder = mkdtempSync(join(tmpdir(), "yoga-"));
try {
  const [input, output] = [join(folder, "yoga.wasm"), join(folder, "yoga.js")];
  writeFileSync(input, wasm);
  execFileSync(
    "pnpm",
    ["--package=binaryen@134.0.0", "dlx", "wasm2js", input, "-O3", "-o", output],
    { stdio: "inherit" },
  );
  let code = readFileSync(output, "utf8");
  code = replace(code, "import * as a from 'a';", "");
  // It starts by itself, with imports it can't find. Here the loader hands them over.
  code = replace(code, /var retasmFunc = asmFunc\(\{[\s\S]*$/g, "");
  write("engine.js", `${code}export const start = (imports) => asmFunc(imports);\n`);
} finally {
  rmSync(folder, { recursive: true });
}

let code = replace(loader, "WebAssembly", "Engine");
code = replace(code, "import.meta.url", '""');
write(
  "loader.js",
  `import { start } from "./engine.js";
// What the loader needs of WebAssembly, with the converted code behind it.
const Engine = {
  RuntimeError: Error,
  instantiate: async (_bytes, imports) => ({ instance: { exports: start(imports) } }),
};
${code}`,
);
for (const [name, content] of files) write(name, content);
write(
  "load.js",
  `import loadEngine from "./loader.js";
import wrapAssembly from "./wrapAssembly.js";
// The bytes only keep the loader from looking for its WebAssembly.
export const loadYoga = async () =>
  wrapAssembly(await loadEngine({ wasmBinary: new Uint8Array(1) }));
export * from "./YGEnums.js";
`,
);
writeFileSync(join(VENDOR, "source.json"), `${JSON.stringify({ version, hash }, null, 2)}\n`);
console.log(`Converted yoga-layout ${version}`);
