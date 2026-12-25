// PROTOTYPE, THROWAWAY (issue 24). Pure chart renderers: data in, SVG/HTML string out.
// No DOM, no window, no React: the same functions run in the browser bundle and in
// `node ssr-check.mjs`, standing in for a Server Component on OpenNext/workerd.
// Built on d3-scale + d3-shape only (research 22: "hand-rolled", ~15 KB).
// Colours are never hex here: marks carry classes that read CSS custom properties
// (--c1..--c3 categorical, --r100..--r900 ink ramp), so light/dark swap in CSS.
// Interactivity is a separate island: marks carry data-tt (tooltip rows as JSON) and
// the island reads them with textContent, never innerHTML.
import { scaleLinear, scaleBand } from 'd3-scale';
import { line, area } from 'd3-shape';

// ---------- formatting (EN/IT, always Europe/Rome: Workers' Intl runs in UTC) ----------
export function fmt(lang) {
  const loc = lang === 'it' ? 'it-IT' : 'en-GB';
  const TZ = { timeZone: 'Europe/Rome' };
  const nf = new Intl.NumberFormat(loc);
  const pf = new Intl.NumberFormat(loc, { style: 'percent', maximumFractionDigits: 0 });
  const ef = new Intl.NumberFormat(loc, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  // EN compacts thousands (€45K); it-IT has no compact form for thousands, so IT
  // reads "45.000 €" in full. Axis ticks use thousands with a "k" in both languages.
  const ek = v => lang === 'it' ? `${nf.format(Math.round(v / 1000))} k€` : `€${nf.format(Math.round(v / 1000))}k`;
  const d = (iso, o) => new Intl.DateTimeFormat(loc, { ...TZ, ...o }).format(new Date(iso + 'T12:00:00Z'));
  return {
    loc,
    n: v => nf.format(v),
    pct: v => pf.format(v),
    pts: v => { const p = Math.round(v * 100); return `${p > 0 ? '+' : p < 0 ? '−' : '±'}${nf.format(Math.abs(p))} ${lang === 'it' ? 'pp' : 'pts'}`; },
    eur: v => ef.format(Math.round(v / 1000) * 1000),
    ek,
    date: iso => d(iso, { day: 'numeric', month: 'short', year: 'numeric' }),
    dayMon: iso => d(iso, { day: 'numeric', month: 'short' }),
    mon: iso => d(iso, { month: 'short' }),
    week: iso => (lang === 'it' ? 'sett. dal ' : 'w/c ') + d(iso, { day: 'numeric', month: 'short' }),
  };
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tt = rows => `data-tt="${esc(JSON.stringify(rows))}"`;
const r1 = v => Math.round(v * 10) / 10;

// A bar whose data end is rounded 4px and whose baseline end is square.
function hbarPath(x0, x1, y, h, r = 4) {
  const w = x1 - x0; if (w <= 0) return '';
  const rr = Math.min(r, w, h / 2);
  return `M${r1(x0)},${r1(y)}H${r1(x1 - rr)}Q${r1(x1)},${r1(y)} ${r1(x1)},${r1(y + rr)}V${r1(y + h - rr)}Q${r1(x1)},${r1(y + h)} ${r1(x1 - rr)},${r1(y + h)}H${r1(x0)}Z`;
}
function vbarPath(x, w, y0, y1, r = 4) { // y0 = baseline (bottom), y1 = top
  const h = y0 - y1; if (h <= 0) return '';
  const rr = Math.min(r, h, w / 2);
  return `M${r1(x)},${r1(y0)}V${r1(y1 + rr)}Q${r1(x)},${r1(y1)} ${r1(x + rr)},${r1(y1)}H${r1(x + w - rr)}Q${r1(x + w)},${r1(y1)} ${r1(x + w)},${r1(y1 + rr)}V${r1(y0)}Z`;
}

// ---------- 1. Bar cell for the ranked skill table ----------
// One row of the "bar table": total share asked (bar length), split into the part asked
// as required (solid ink) and the rest (light ink), with a 2px surface gap between.
// reqShare null = required share is insufficient: the bar is drawn unsplit, hatched.
export function barCell({ share, reqShare, max, w = 160, h = 12 }) {
  const x = scaleLinear().domain([0, max]).range([0, w]);
  const total = x(share);
  let marks;
  if (reqShare == null) {
    marks = `<path class="m-unsplit" d="${hbarPath(0, total, 0, h)}"/>`;
  } else {
    const xr = total * reqShare;
    const gap = xr > 1 && total - xr > 3 ? 2 : 0;
    marks = (xr > 0.5 ? `<path class="m-req" d="${gap ? `M0,0H${r1(xr - gap / 2)}V${h}H0Z` : hbarPath(0, xr, 0, h)}"/>` : '') +
      (total - xr > 0.5 ? `<path class="m-opt" d="${hbarPath(xr + gap / 2, total, 0, h)}"/>` : '');
  }
  return `<svg class="barcell" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" focusable="false">${marks}</svg>`;
}

// ---------- 2. Weekly columns (new jobs per week) ----------
// points: [{ week, value|null, n, insufficient, degraded: [source] }]
export function weeklyColumns({ points, f, t, h = 180, w = 640, breaks = [] }) {
  const m = { t: 10, r: 8, b: 26, l: 40 };
  const vals = points.filter(p => p.value != null).map(p => p.value);
  const y = scaleLinear().domain([0, Math.max(1, ...vals)]).nice(4).range([h - m.b, m.t]);
  const x = scaleBand().domain(points.map(p => p.week)).range([m.l, w - m.r]).paddingInner(points.length > 30 ? 0.18 : 0.3);
  const bw = Math.min(24, x.bandwidth());
  const off = (x.bandwidth() - bw) / 2;
  const grid = y.ticks(4).map(v => `<line class="grid" x1="${m.l}" x2="${w - m.r}" y1="${r1(y(v))}" y2="${r1(y(v))}"/><text class="tick" x="${m.l - 6}" y="${r1(y(v)) + 4}" text-anchor="end">${f.n(v)}</text>`).join('');
  const out = points.map(p => p.degraded?.length ? `<rect class="outage" x="${r1(x(p.week))}" y="${m.t}" width="${r1(x.bandwidth())}" height="${h - m.b - m.t}"/>` : '').join('');
  const bars = points.map(p => {
    const bx = x(p.week) + off;
    if (p.value == null) return `<line class="gapmark" x1="${r1(bx)}" x2="${r1(bx + bw)}" y1="${h - m.b - 1}" y2="${h - m.b - 1}"/>`;
    return `<path class="m-c1" d="${vbarPath(bx, bw, h - m.b, y(p.value))}"/>`;
  }).join('');
  const labels = monthTicks(points.map(p => p.week), f).map(({ i, label }) => `<text class="tick" x="${r1(x(points[i].week) + x.bandwidth() / 2)}" y="${h - 8}" text-anchor="middle">${label}</text>`).join('');
  const brk = breaks.map(b => { const bx = x(b.week); if (bx == null) return ''; return refLine(bx, m.t, h - m.b, b.label, w); }).join('');
  const hits = points.map(p => hit(x(p.week), m.t, x.bandwidth(), h - m.b - m.t, [[f.week(p.week), '']].concat(
    p.value == null ? [[t.tooFew(p.n), '']] : [[f.n(p.value), t.newJobs]],
    p.degraded?.length ? [[t.outage(p.degraded), '']] : []))).join('');
  return svgWrap(w, h, `${grid}<line class="axis" x1="${m.l}" x2="${w - m.r}" y1="${h - m.b}" y2="${h - m.b}"/>${out}${bars}${brk}${labels}${hits}`);
}

// ---------- 3. Line chart (open jobs, scope shares, skill trend) ----------
// series: [{ key, label, slot (1..3), points: [{ week, value|null }] }]; gaps never interpolated.
export function lineChart({ series, weeks, f, t, yFmt, yDomain, h = 180, w = 640, breaks = [], outages = [], endLabels = true }) {
  const m = { t: 12, r: endLabels ? 112 : 10, b: 26, l: 44 };
  const all = series.flatMap(s => s.points.filter(p => p.value != null).map(p => p.value));
  const y = scaleLinear().domain(yDomain || [0, Math.max(1e-9, ...all)]).nice(4).range([h - m.b, m.t]);
  const x = scaleLinear().domain([0, Math.max(1, weeks.length - 1)]).range([m.l, w - m.r]);
  const idx = new Map(weeks.map((wk, i) => [wk, i]));
  const grid = y.ticks(4).map(v => `<line class="grid" x1="${m.l}" x2="${w - m.r}" y1="${r1(y(v))}" y2="${r1(y(v))}"/><text class="tick" x="${m.l - 6}" y="${r1(y(v)) + 4}" text-anchor="end">${yFmt(v)}</text>`).join('');
  const step = weeks.length > 1 ? x(1) - x(0) : 20;
  const out = outages.map(wk => idx.has(wk) ? `<rect class="outage" x="${r1(x(idx.get(wk)) - step / 2)}" y="${m.t}" width="${r1(step)}" height="${h - m.b - m.t}"/>` : '').join('');
  const gen = line().defined(p => p.value != null).x(p => x(idx.get(p.week))).y(p => y(p.value));
  const wash = area().defined(p => p.value != null).x(p => x(idx.get(p.week))).y0(h - m.b).y1(p => y(p.value));
  const paths = series.map(s => (series.length === 1 ? `<path class="wash s${s.slot}" d="${wash(s.points)}"/>` : '') + `<path class="ln s${s.slot}" d="${gen(s.points)}"/>`).join('');
  // isolated points (a value with gaps on both sides) get a dot, or they would vanish
  const dots = series.map(s => s.points.map((p, i) => {
    const prev = s.points[i - 1], next = s.points[i + 1];
    const last = i === s.points.length - 1 || s.points.slice(i + 1).every(q => q.value == null);
    if (p.value == null) return '';
    if (last || ((!prev || prev.value == null) && (!next || next.value == null))) return `<circle class="dot s${s.slot}" cx="${r1(x(idx.get(p.week)))}" cy="${r1(y(p.value))}" r="4"/>`;
    return '';
  }).join('')).join('');
  // direct end labels, nudged only if they would collide, with a leader line
  let ends = series.map(s => { const lp = [...s.points].reverse().find(p => p.value != null); return lp ? { s, y: y(lp.value), y0: y(lp.value), x: x(idx.get(lp.week)), v: lp.value } : null; }).filter(Boolean).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
  const labels = endLabels ? ends.map(e => `${Math.abs(e.y - e.y0) > 2 ? `<line class="leader" x1="${r1(e.x + 6)}" x2="${r1(w - m.r + 6)}" y1="${r1(e.y0)}" y2="${r1(e.y)}"/>` : ''}<text class="endlbl" x="${w - m.r + 10}" y="${r1(e.y) + 4}"><tspan class="v">${yFmt(e.v)}</tspan> ${esc(e.s.label)}</text>`).join('') : '';
  const xl = monthTicks(weeks, f).map(({ i, label }) => `<text class="tick" x="${r1(x(i))}" y="${h - 8}" text-anchor="middle">${label}</text>`).join('');
  const brk = breaks.map(b => idx.has(b.week) ? refLine(x(idx.get(b.week)), m.t, h - m.b, b.label, w) : '').join('');
  const hits = weeks.map((wk, i) => {
    const rows = [[f.week(wk), '']].concat(series.map(s => { const p = s.points[i]; return [p && p.value != null ? yFmt(p.value) : t.tooFewShort, s.label, s.slot]; }));
    const deg = outages.includes(wk) ? [[t.outageShort, '']] : [];
    return hit(x(i) - step / 2, m.t, step, h - m.b - m.t, rows.concat(deg), x(i));
  }).join('');
  return svgWrap(w, h, `${grid}<line class="axis" x1="${m.l}" x2="${w - m.r}" y1="${h - m.b}" y2="${h - m.b}"/>${out}${paths}${dots}${brk}${labels}${xl}${hits}`);
}

// ---------- 4. Salary ranges per salary market ----------
// rows: [{ key, label, p25, p50, p75, n, insufficient }]; one shared € axis.
// Each row: its name and n above (text ink), the p25–p75 band (slot 1) with the median as a
// 2.5px ink tick, the median value above the tick, and p25 / p75 in small text at the band ends.
export function salaryRanges({ rows, f, t, w = 640, domain }) {
  const m = { t: 4, r: 16, b: 24, l: 16 }, rowH = 74, h = m.t + rows.length * rowH + (rows.some(r => !r.insufficient) ? m.b : 0);
  const vals = rows.filter(r => !r.insufficient).flatMap(r => [r.p25, r.p75]);
  const x = scaleLinear().domain(domain || [Math.min(20000, ...vals), Math.max(80000, ...vals)]).nice(w < 450 ? 3 : 5).range([m.l, w - m.r]);
  const grid = !vals.length ? '' : x.ticks(w < 450 ? 3 : 5).map(v => `<line class="grid" y1="${m.t + 20}" y2="${h - m.b}" x1="${r1(x(v))}" x2="${r1(x(v))}"/><text class="tick" y="${h - 6}" x="${r1(x(v))}" text-anchor="middle">${f.ek(v)}</text>`).join('');
  const body = rows.map((r, i) => {
    const top = m.t + i * rowH, cy = top + 46;
    const name = `<text class="rname" x="${m.l}" y="${top + 13}"><tspan class="v">${esc(r.label)}${r.mark ? ' *' : ''}</tspan>${r.insufficient ? '' : `<tspan dx="8">${esc(t.quoted)}: ${f.n(r.n)}</tspan>`}</text>`;
    if (r.insufficient) return name + `<rect class="thinslot" x="${m.l}" y="${cy - 8}" width="30" height="16" rx="3"/><text class="rname" x="${m.l + 40}" y="${cy + 4.5}">${esc(t.tooFew(r.n))}</text>`;
    const x25 = x(r.p25), x50 = x(r.p50), x75 = x(r.p75);
    return name +
      `<path class="m-band" d="M${r1(x25 + 3)},${cy - 5}H${r1(x75 - 3)}Q${r1(x75)},${cy - 5} ${r1(x75)},${cy - 2}V${cy + 2}Q${r1(x75)},${cy + 5} ${r1(x75 - 3)},${cy + 5}H${r1(x25 + 3)}Q${r1(x25)},${cy + 5} ${r1(x25)},${cy + 2}V${cy - 2}Q${r1(x25)},${cy - 5} ${r1(x25 + 3)},${cy - 5}Z"/>` +
      `<line class="m-median" x1="${r1(x50)}" x2="${r1(x50)}" y1="${cy - 9}" y2="${cy + 9}"/>` +
      `<text class="rlbl" x="${r1(x50)}" y="${cy - 13}" text-anchor="middle"><tspan class="v">${f.eur(r.p50)}</tspan></text>` +
      `<text class="tick" x="${r1(x25)}" y="${cy + 21}" text-anchor="middle">${f.ek(r.p25)}</text><text class="tick" x="${r1(x75)}" y="${cy + 21}" text-anchor="middle">${f.ek(r.p75)}</text>` +
      hit(x25 - 6, cy - 16, x75 - x25 + 12, 32, [[r.label, ''], [f.eur(r.p25), t.p25], [f.eur(r.p50), t.p50], [f.eur(r.p75), t.p75], [f.n(r.n), t.quoted]]);
  }).join('');
  return svgWrap(w, h, grid + body);
}

// ---------- 5. Tall segmented bar (seniority mix, ordinal ink ramp) ----------
// parts: [{ key, label, share, step }] in order; step 'unknown' = dashed neutral.
export function segBar({ parts, f, w = 640, h = 28 }) {
  const x = scaleLinear().domain([0, 1]).range([0, w]);
  let acc = 0; const gap = 2;
  const segs = parts.filter(p => p.share > 0).map((p, i, arr) => {
    const x0 = x(acc) + (i ? gap / 2 : 0); acc += p.share; const x1 = x(acc) - (i < arr.length - 1 ? gap / 2 : 0);
    const bw = Math.max(0, x1 - x0); const label = f.pct(p.share);
    const fits = bw > label.length * 7.5 + 12;
    return `<g ${tt([[label, p.label]])} class="seg-g"><rect class="seg ${p.step === 'unknown' ? 'seg-unk' : p.step}" x="${r1(x0)}" y="0" width="${r1(bw)}" height="${h}" rx="4"/>` +
      (fits ? `<text class="seglbl ${p.ink || ''}" x="${r1(x0 + 8)}" y="${h / 2 + 4.5}">${label}</text>` : '') + `</g>`;
  }).join('');
  return `<svg class="chart segbar" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="presentation">${segs}</svg>`;
}

// ---------- helpers ----------
function monthTicks(weeks, f) {
  const out = []; let prev = '';
  weeks.forEach((wk, i) => { const mo = wk.slice(0, 7); if (mo !== prev) { prev = mo; out.push({ i, label: f.mon(wk) }); } });
  const every = out.length > 8 ? 2 : 1;
  return out.filter((_, k) => k % every === 0);
}
function refLine(x, y0, y1, label, w) {
  const flip = w && x > w * 0.6; // late in the span: label to the left of the line
  return `<line class="refline" x1="${r1(x)}" x2="${r1(x)}" y1="${y0}" y2="${y1}"/><text class="reflbl" x="${r1(flip ? x - 4 : x + 4)}" y="${y0 + 10}" text-anchor="${flip ? 'end' : 'start'}">${esc(label)}</text>`;
}
function hit(x, y, w, h, rows, cx) {
  return `<g class="hit" ${tt(rows)}><rect x="${r1(x)}" y="${r1(y)}" width="${r1(Math.max(w, 1))}" height="${r1(h)}"/>${cx != null ? `<line class="xhair" x1="${r1(cx)}" x2="${r1(cx)}" y1="${r1(y)}" y2="${r1(y + h)}"/>` : ''}</g>`;
}
function svgWrap(w, h, inner) {
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="presentation" focusable="false">${inner}</svg>`;
}
