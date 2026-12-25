// PROTOTYPE: bundles charts.mjs + insights-mock.mjs into proto.bundle.js (classic script, opens from file://)
// and prints the client cost of the chart module alone. Run: node build.mjs
import * as esbuild from 'esbuild';
import { gzipSync } from 'node:zlib';
await esbuild.build({ entryPoints: ['entry.mjs'], bundle: true, format: 'iife', globalName: 'Proto', outfile: 'proto.bundle.js', minify: true, legalComments: 'none' });
const r = await esbuild.build({ stdin: { contents: 'export * from "./charts.mjs"', resolveDir: '.' }, bundle: true, format: 'esm', minify: true, write: false, legalComments: 'none' });
const b = r.outputFiles[0].contents;
console.log(`charts.mjs + d3-scale + d3-shape: ${(b.length / 1024).toFixed(1)} KB min, ${(gzipSync(b, { level: 9 }).length / 1024).toFixed(1)} KB min+gz`);
