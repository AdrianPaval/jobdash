// Made by scripts/convert-yoga.ts from yoga-layout 3.2.1 (MIT, Copyright (c) Facebook, Inc. and its affiliates). Don't edit.
import loadEngine from "./loader.js";
import wrapAssembly from "./wrapAssembly.js";
// The bytes only keep the loader from looking for its WebAssembly.
export const loadYoga = async () =>
  wrapAssembly(await loadEngine({ wasmBinary: new Uint8Array(1) }));
export * from "./YGEnums.js";
