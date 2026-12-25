// PROTOTYPE, THROWAWAY (issue 24). Confirms research 22's library lean: the chart module
// renders complete SVG with no DOM (plain Node, no jsdom), as a React Server Component
// would on OpenNext/workerd. Run: node ssr-check.mjs  -> writes ssr-snapshot.html and
// prints byte counts. The Phase 0 check repeats this inside a real Server Component on workerd.
import { writeFileSync } from 'node:fs';
import * as C from './charts.mjs';
import { readInsights } from './insights-mock.mjs';

if (typeof document !== 'undefined' || typeof window !== 'undefined') throw new Error('a DOM is present; this check must run without one');
const t = { tooFew: n => `n = ${n}, too few to show`, tooFewShort: 'too few', newJobs: 'new jobs', outage: s => `${s.join(', ')} unavailable`, outageShort: 'source outage', p25: '25th percentile', p50: 'median', p75: '75th percentile', quoted: 'salaries quoted' };
const out = [];
for (const lang of ['en', 'it']) {
  const f = C.fmt(lang);
  const d = readInsights({ roleId: 1, scope: 'remote_italy_ok', stateKey: 'normal', cvSkills: new Set(['typescript', 'react', 'node.js']), cvTargetRole: 1 });
  const parts = {
    barCell: C.barCell({ share: .62, reqShare: .78, max: .8 }),
    weeklyColumns: C.weeklyColumns({ points: d.newJobs, f, t, breaks: d.breaks.map(b => ({ week: b.week, label: 'method changed' })) }),
    lineChart: C.lineChart({ series: [{ key: 'r', label: 'Remote', slot: 1, points: d.scopeShare.remote }, { key: 'i', label: 'Open to Italy', slot: 2, points: d.scopeShare.italy }], weeks: d.weeks, f, t, yFmt: f.pct, yDomain: [0, 1], outages: d.outageWeeks }),
    salaryRanges: C.salaryRanges({ rows: d.salary.map(s => ({ ...s, label: s.key, insufficient: s.status !== 'ok' })), f, t }),
    segBar: C.segBar({ parts: d.seniority.map((s, i) => ({ ...s, label: s.key, step: s.key === 'unknown' ? 'unknown' : 'o' + (i + 1) })), f }),
  };
  for (const [k, svg] of Object.entries(parts)) {
    if (!svg.startsWith('<svg')) throw new Error(`${k} did not render SVG`);
    out.push({ lang, chart: k, bytes: Buffer.byteLength(svg), paths: (svg.match(/<path/g) || []).length });
  }
  out.push({ lang, chart: 'format sample', bytes: 0, paths: `${f.n(12345.6)} | ${f.pct(.643)} | ${f.eur(45000)} | ${f.ek(45000)} | ${f.date('2026-12-23')} | ${f.week('2026-12-21')}` });
  writeFileSync(new URL(`./ssr-snapshot-${lang}.html`, import.meta.url), `<!DOCTYPE html><meta charset="utf-8"><title>PROTOTYPE ssr snapshot ${lang}</title><style>:root{--c1:#3549AC;--c2:#BD60B6;--r300:#A0BDFD;--r400:#81A2F0;--r600:#4B6ECC;--r700:#3556B1;--r900:#142A72}svg{display:block;max-width:720px;margin:16px;font:12px sans-serif}.grid{stroke:#EDF0F5}.axis{stroke:#D9DFE8}.ln{fill:none;stroke-width:2}.s1{stroke:var(--c1)}.s2{stroke:var(--c2)}.wash{fill:var(--c1);opacity:.1}.m-c1,.m-req,.m-band{fill:var(--c1)}.m-opt{fill:var(--r300)}.m-median{stroke:#141A26;stroke-width:2}.hit rect{fill:transparent}.xhair{display:none}.o1{fill:var(--r400)}.o2{fill:var(--r600)}.o3{fill:var(--r700)}.o4{fill:var(--r900)}.seg-unk{fill:#EDF0F5;stroke:#566177;stroke-dasharray:3 2}.outage{fill:#566177;opacity:.12}.refline{stroke:#566177;stroke-width:1.5;stroke-dasharray:6 4}.gapmark{stroke:#566177;stroke-dasharray:2 3}</style><body><p>Rendered by node with no DOM (${lang}).</p>${Object.values(parts).join('\n')}`);
}
console.table(out);
console.log('OK: every chart rendered to SVG on the server, without a DOM.');
