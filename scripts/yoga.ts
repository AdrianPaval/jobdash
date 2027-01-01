import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

export const VENDOR = join(import.meta.dirname, "../apps/web/vendor/yoga");

/** The Yoga that the PDF library is installed with. */
export function readYoga() {
  let path = join(import.meta.dirname, "../apps/web/package.json");
  for (const name of ["@react-pdf/renderer", "@react-pdf/layout", "yoga-layout"])
    path = createRequire(path).resolve(name);
  const dist = dirname(dirname(path));
  const { version } = JSON.parse(readFileSync(join(dist, "../package.json"), "utf8")) as {
    version: string;
  };
  const source = readFileSync(join(dist, "binaries/yoga-wasm-base64-esm.js"), "utf8");
  const [, bytes] = /data:application\/octet-stream;base64,([A-Za-z\d+/=]+)/.exec(source) ?? [];
  if (!bytes) throw new Error(`No WebAssembly in yoga-layout ${version}`);
  const read = (file: string) =>
    readFileSync(join(dist, "src", file), "utf8")
      .replaceAll("./generated/", "./")
      .replace(/\n\/\/# sourceMappingURL=.*/, "\n");
  return {
    version,
    hash: createHash("sha256").update(source).digest("hex"),
    wasm: Buffer.from(bytes, "base64"),
    /** What starts the WebAssembly, without it. */
    loader: source.replace(bytes, ""),
    files: [
      ["wrapAssembly.js", read("wrapAssembly.js")],
      ["YGEnums.js", read("generated/YGEnums.js")],
    ] as const,
  };
}
