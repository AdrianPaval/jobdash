// PROTOTYPE, THROWAWAY (issue 24). DEMO DATA: invented numbers, shaped like ADR 0025's
// market_stat / market_day rows, plus a reader that mimics core/insights: thresholds are
// applied here, and an insufficient value never leaves this module ({ status, n } only).

// ---------- seeded randomness ----------
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const rng = key => mulberry(hash(key));

// ---------- catalogue ----------
export const THRESHOLDS = { pool: 30, salaries: 30, closes: 30, requiredShare: 10 }; // core/scoring config
export const ROLES = [
  { id: 0, en: 'All tech roles', it: 'Tutti i ruoli tech' },
  { id: 1, en: 'Full-stack developer', it: 'Sviluppatore full-stack' },
  { id: 2, en: 'Frontend developer', it: 'Sviluppatore frontend' },
  { id: 3, en: 'Backend developer', it: 'Sviluppatore backend' },
  { id: 4, en: 'DevOps / platform engineer', it: 'Ingegnere DevOps / piattaforma' },
  { id: 5, en: 'Data engineer', it: 'Data engineer' },
  { id: 6, en: 'Mobile developer', it: 'Sviluppatore mobile' },
  { id: 7, en: 'QA / test engineer', it: 'Ingegnere QA / test' },
  { id: 8, en: 'Machine learning engineer', it: 'Ingegnere machine learning' },
  { id: 9, en: 'Engineering manager', it: 'Engineering manager' },
];
// 90-day pool per scope. Scope codes: global | remote | italy | remote_italy_ok (both toggles, proposed).
const POOL = {
  0: [4920, 3410, 1530, 1010], 1: [1180, 820, 410, 255], 2: [760, 540, 230, 151], 3: [1010, 690, 330, 212],
  4: [520, 380, 160, 98], 5: [430, 300, 120, 71], 6: [190, 120, 41, 22], 7: [160, 104, 52, 31], 8: [380, 250, 70, 39], 9: [210, 120, 96, 26],
};
export const SCOPES = ['global', 'remote', 'italy', 'remote_italy_ok'];
export const scopeOf = (remote, italy) => remote && italy ? 'remote_italy_ok' : remote ? 'remote' : italy ? 'italy' : 'global';

// skills: [name, base share asked, share of askers that require it, category factor]
const SK = {
  core: [['TypeScript', .62, .78, 1], ['JavaScript', .48, .55, 1], ['React', .52, .74, 1], ['Node.js', .41, .66, 1], ['Python', .30, .62, 1], ['SQL', .34, .50, 1],
    ['PostgreSQL', .29, .48, 1], ['AWS', .33, .44, 1], ['Docker', .31, .37, 1], ['Kubernetes', .22, .41, 1], ['Git', .38, .30, .5], ['REST APIs', .30, .40, 1],
    ['GraphQL', .14, .35, 1], ['Next.js', .19, .52, 1], ['CI/CD', .26, .28, .5], ['Testing', .27, .33, .5], ['Go', .12, .63, 1], ['Java', .16, .70, 1],
    ['Terraform', .12, .38, 1], ['Linux', .16, .32, 1], ['Redis', .11, .26, 1], ['MongoDB', .10, .30, 1], ['Vue.js', .09, .62, 1], ['Angular', .08, .66, 1],
    ['CSS', .22, .45, 1], ['HTML', .18, .40, 1], ['Tailwind CSS', .10, .30, 1], ['GCP', .11, .30, 1], ['Azure', .10, .36, 1], ['Kafka', .08, .34, 1],
    ['Microservices', .14, .36, .5], ['Agile', .24, .14, .25], ['English', .40, .70, .25], ['Italian', .12, .76, .25], ['Communication', .30, .20, .25],
    ['Vitest', .05, .25, 1], ['Jest', .10, .30, 1], ['Playwright', .06, .26, 1], ['Cypress', .07, .30, 1], ['Storybook', .05, .22, 1], ['Accessibility', .07, .30, .5],
    ['Design systems', .06, .32, .5], ['LLM APIs', .09, .34, 1], ['Rust', .05, .50, 1], ['C#', .07, .72, 1], ['.NET', .07, .72, 1], ['PHP', .06, .70, 1],
    ['Spark', .04, .55, 1], ['dbt', .03, .50, 1], ['Airflow', .03, .45, 1], ['React Native', .04, .70, 1], ['Swift', .03, .80, 1], ['Kotlin', .04, .76, 1],
    ['Cloudflare Workers', .015, .30, 1], ['Figma', .05, .20, 1], ['Security', .09, .25, .5]],
};
const BOOST = { // role-specific multipliers on base share
  1: { TypeScript: 1.25, React: 1.3, 'Node.js': 1.55, 'Next.js': 1.5, PostgreSQL: 1.3, Python: .7, Java: .6, Go: .7, Spark: .1, Swift: .1, Kotlin: .1 },
  2: { React: 1.6, TypeScript: 1.3, CSS: 2.6, HTML: 2.6, 'Next.js': 1.8, 'Node.js': .5, Python: .15, Java: .1, Go: .1, Kubernetes: .2, Terraform: .1, Accessibility: 3.5, 'Design systems': 3.5, Storybook: 4, Figma: 3, 'Tailwind CSS': 2.3, Playwright: 1.8, Jest: 1.6, Vitest: 2, Cypress: 1.6, 'Vue.js': 2, Angular: 2, SQL: .3, PostgreSQL: .2, AWS: .4, Docker: .3 },
  3: { 'Node.js': 1.3, Python: 1.7, Go: 2.6, Java: 2.6, PostgreSQL: 1.6, Kafka: 2.4, Redis: 2, Microservices: 2, React: .25, CSS: .1, HTML: .1, 'Next.js': .2, Kubernetes: 1.5 },
  4: { Kubernetes: 3.2, Terraform: 5, AWS: 2, Docker: 2.4, Linux: 4, 'CI/CD': 2.6, GCP: 2, Azure: 2, Go: 1.6, Python: 1.4, React: .1, CSS: .05, TypeScript: .3, Security: 2.4 },
  5: { Python: 2.9, SQL: 2.6, Spark: 14, dbt: 18, Airflow: 18, Kafka: 3, AWS: 1.5, GCP: 2.2, React: .05, CSS: .05, TypeScript: .2, 'Node.js': .2 },
  6: { 'React Native': 14, Swift: 22, Kotlin: 17, TypeScript: 1.0, React: .9, CSS: .3, Python: .2, Kubernetes: .1 },
  7: { Playwright: 8, Cypress: 7, Testing: 3, Jest: 3, 'CI/CD': 1.8, Python: 1.3, Java: 1.4, React: .4 },
  8: { Python: 2.8, 'LLM APIs': 5, AWS: 1.4, GCP: 2, Spark: 4, React: .2, CSS: .05, TypeScript: .5 },
  9: { Agile: 2.4, Communication: 2.4, Microservices: 1.3, React: .6, CSS: .1 },
};

// ---------- time ----------
const DAY = 864e5;
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const mondayOf = s => { const d = new Date(s + 'T00:00:00Z'); const k = (d.getUTCDay() + 6) % 7; return iso(d - k * DAY); };
export const AS_OF = '2026-12-23';
export const STATES = {
  normal: { key: 'normal', launch: '2026-01-05', label: 'Normal · one year of history' },
  warm: { key: 'warm', launch: '2026-11-09', label: 'Warming up · day 45 (trends, no Δ)' },
  cold: { key: 'cold', launch: '2026-12-11', label: 'Cold start · day 13 (snapshot only)' },
};
const OUTAGES = [{ day: '2026-11-17', sources: ['Himalayas'] }, { day: '2026-11-18', sources: ['Himalayas'] }, { day: '2026-11-19', sources: ['Himalayas'] }, { day: '2026-08-04', sources: ['Remotive', 'WWR'] }];
const VERSION_BREAK = { metric: 'skill_demand', day: '2026-10-05', from: 1, to: 2 };
const SOURCES = { global: [['Himalayas', .41], ['Greenhouse', .17], ['Ashby', .11], ['Lever', .08], ['Jobicy', .14], ['Remotive', .09], ['WWR', .07], ['RemoteOK', .05], ['Jooble', .10]],
  remote: [['Himalayas', .52], ['Jobicy', .19], ['Remotive', .13], ['WWR', .10], ['RemoteOK', .07], ['Greenhouse', .09], ['Ashby', .06], ['Lever', .04]],
  italy: [['Himalayas', .38], ['Jooble', .29], ['Greenhouse', .13], ['Ashby', .10], ['Lever', .09], ['Jobicy', .08], ['Remotive', .03]],
  remote_italy_ok: [['Himalayas', .61], ['Jobicy', .21], ['Remotive', .08], ['Ashby', .07], ['Greenhouse', .05], ['WWR', .03]] };

// ---------- the market_stat rows (generated lazily per role × scope) ----------
// Each row: { metric, scope, role_id, day, skill_id, bucket, value, sample_size, version }
const cache = new Map();
export function rowsFor(roleId, scope, stateKey) {
  const k = `${roleId}|${scope}|${stateKey}`; if (cache.has(k)) return cache.get(k);
  const st = STATES[stateKey], r = rng(k), rows = [];
  const scIdx = SCOPES.indexOf(scope);
  const coldFactor = stateKey === 'cold' ? .62 : stateKey === 'warm' ? .86 : 1; // pool still filling up
  const pool = Math.round(POOL[roleId][scIdx] * coldFactor);
  const push = (metric, day, value, n, extra = {}) => rows.push({ metric, scope, role_id: roleId, day, skill_id: 0, bucket: '', value, sample_size: n, version: 1, ...extra });
  const weeks = []; for (let t = Date.parse(mondayOf(st.launch) + 'T00:00:00Z'); t <= Date.parse(AS_OF + 'T00:00:00Z'); t += 7 * DAY) weeks.push(iso(t));
  const today = AS_OF;
  // pool_size: weekly Monday rows (downsampled history) + today
  weeks.forEach((w, i) => { const ramp = Math.min(1, (i + 1) / 13); const v = Math.round(pool * (0.78 + 0.22 * ramp) * (0.92 + 0.16 * Math.sin(i / 8)) * (0.97 + r() * 0.06)); push('pool_size', w, v, v); });
  push('pool_size', today, pool, pool);
  // new_jobs: weekly sums (see the ADR note: flow metrics need a weekly-sum row when downsampled)
  const weekly = pool / 13;
  weeks.forEach((w, i) => { const deg = OUTAGES.some(o => mondayOf(o.day) === w); const season = w.slice(5, 7) === '08' ? .55 : w.slice(5, 7) === '12' && w.slice(8) > '15' ? .6 : 1; const v = i === 0 && stateKey !== 'normal' ? null : Math.round(weekly * season * (0.85 + r() * 0.3) * (deg ? .7 : 1)); if (v != null) push('new_jobs', w, v, v, { bucket: 'week' }); });
  weeks.forEach((w, i) => { const v = Math.round(pool * 0.58 * (0.9 + 0.12 * Math.sin(i / 6)) * (0.97 + r() * 0.05)); push('open_jobs', w, v, v); });
  // skills: top 50 by demand
  const boost = BOOST[roleId] || {};
  const scBias = { global: 1, remote: 1, italy: 1, remote_italy_ok: 1 };
  let skills = SK.core.map(([name, base, req, factor], id) => {
    const rr = rng(k + name); const b = (boost[name] ?? 1) * scBias[scope];
    let share = Math.min(.92, base * b * (0.85 + rr() * 0.3));
    if (scope.includes('italy') && name === 'Italian') share = Math.min(.9, share * (scope === 'italy' ? 3.2 : 1.6));
    if (scope.includes('italy') && name === 'Java') share *= 1.4;
    return { id: id + 1, name, share, req: Math.min(.95, req * (0.9 + rr() * 0.2)), factor };
  });
  skills.forEach(s => { s.demand = s.share * (1 + s.req) * s.factor; });
  skills = skills.sort((a, b) => b.demand - a.demand).slice(0, 50);
  skills.forEach((s, rank) => {
    const rr = rng(k + s.name + 't'); const drift = (rr() - 0.45) * 0.5; // relative change over the year
    const withSkill = Math.round(pool * s.share * 0.82); // done requisitions with the skill
    weeks.forEach((w, i) => {
      const f = 1 + drift * (i / Math.max(1, weeks.length - 1) - 1);
      const v2 = w >= VERSION_BREAK.day;
      const share = s.share * f * (0.95 + rr() * 0.1) * (v2 ? 1 : 0.93);
      const n = Math.round(pool * (0.78 + 0.22 * Math.min(1, (i + 1) / 13)));
      rows.push({ metric: 'skill_share', scope, role_id: roleId, day: w, skill_id: s.id, bucket: '', value: share, sample_size: n, version: v2 ? 2 : 1 });
      rows.push({ metric: 'skill_demand', scope, role_id: roleId, day: w, skill_id: s.id, bucket: '', value: share * (1 + s.req) * s.factor, sample_size: n, version: v2 ? 2 : 1 });
    });
    rows.push({ metric: 'skill_share', scope, role_id: roleId, day: today, skill_id: s.id, bucket: '', value: s.share, sample_size: pool, version: 2 });
    rows.push({ metric: 'skill_demand', scope, role_id: roleId, day: today, skill_id: s.id, bucket: '', value: s.demand, sample_size: pool, version: 2 });
    rows.push({ metric: 'skill_required_share', scope, role_id: roleId, day: today, skill_id: s.id, bucket: '', value: s.req, sample_size: withSkill, version: 1 });
  });
  // seniority (bucket)
  const sen = [['junior', .09], ['mid', .29], ['senior', .38], ['lead', .10], ['unknown', .14]];
  const sj = sen.map(([b, v]) => [b, v * (0.85 + r() * 0.3)]); const tot = sj.reduce((a, [, v]) => a + v, 0);
  sj.forEach(([b, v]) => push('seniority_share', today, v / tot, pool, { bucket: b }));
  // disclosure, time to close
  push('salary_disclosed_share', today, scope === 'italy' ? .27 : scope === 'remote' ? .44 : scope === 'remote_italy_ok' ? .36 : .39, pool);
  const closes = Math.round(pool * (scope === 'remote' || scope === 'remote_italy_ok' ? .07 : .17) * coldFactor);
  push('time_to_close_p50', today, Math.round(22 + r() * 14), closes);
  if (roleId === 0) (SOURCES[scope]).forEach(([src, v]) => push('source_share', today, v, pool, { bucket: src }));
  const out = { rows, weeks, pool };
  cache.set(k, out); return out;
}
// salary rows are per salary market, not per scope
const SAL = { // [p25, p50, p75, n] italy_based, remote_italy (EUR / yr)
  0: [[34000, 42000, 52000, 412], [48000, 62000, 81000, 655]], 1: [[35000, 43000, 52000, 96], [50000, 64000, 82000, 141]], 2: [[31000, 38000, 46000, 58], [46000, 58000, 74000, 87]],
  3: [[36000, 45000, 55000, 81], [52000, 66000, 85000, 112]], 4: [[38000, 47000, 58000, 39], [55000, 70000, 90000, 64]], 5: [[37000, 46000, 56000, 33], [54000, 68000, 86000, 47]],
  6: [[33000, 40000, 48000, 12], [47000, 60000, 76000, 23]], 7: [[29000, 35000, 42000, 17], [41000, 52000, 64000, 21]], 8: [[40000, 50000, 62000, 26], [60000, 78000, 98000, 44]], 9: [[52000, 64000, 78000, 31], [70000, 92000, 115000, 34]],
};

// ---------- the reader (core/insights) ----------
const ok = (value, n) => ({ status: 'ok', value, n });
const thin = n => ({ status: 'insufficient', n });
const gate = (value, n, min) => n >= min ? ok(value, n) : thin(n);

export function readInsights({ roleId, scope, stateKey, cvSkills, cvTargetRole }) {
  const st = STATES[stateKey];
  const { rows, weeks } = rowsFor(roleId, scope, stateKey);
  const latest = AS_OF;
  const at = (metric, extra = {}) => rows.filter(r => r.metric === metric && r.day === latest && Object.entries(extra).every(([k, v]) => r[k] === v));
  const pool = at('pool_size')[0];
  const historyDays = Math.round((Date.parse(latest) - Date.parse(st.launch)) / DAY) + 1;
  const poolOk = pool.value >= THRESHOLDS.pool;
  const series = (metric, skillId = 0, bucket = '') => weeks.map(w => { const r0 = rows.find(r => r.metric === metric && r.day === w && r.skill_id === skillId && r.bucket === bucket); return { week: w, value: r0 ? r0.value : null, n: r0 ? r0.sample_size : 0, version: r0?.version }; });
  const poolSeries = series('pool_size');
  const gateSeries = (s, min = THRESHOLDS.pool) => s.map((p, i) => ({ ...p, value: poolSeries[i].n >= min && p.value != null ? p.value : null, n: poolSeries[i].n }));
  const skills = at('skill_demand').sort((a, b) => b.value - a.value).map((d, rank) => {
    const share = at('skill_share', { skill_id: d.skill_id })[0];
    const req = at('skill_required_share', { skill_id: d.skill_id })[0];
    const name = SK.core[d.skill_id - 1][0];
    const tr = gateSeries(series('skill_share', d.skill_id));
    const ago = tr.length > 13 ? tr[tr.length - 14] : null; // 13 weeks ≈ 90 days back
    return {
      id: d.skill_id, name, rank: rank + 1, demand: d.value,
      share: gate(share.value, pool.value, THRESHOLDS.pool),
      required: gate(req.value, req.sample_size, THRESHOLDS.requiredShare),
      delta90: historyDays >= 90 && ago && ago.value != null ? ok(share.value - ago.value, pool.value) : null,
      trend: tr,
      onCv: cvSkills ? cvSkills.has(name.toLowerCase()) : null,
    };
  });
  // market-fit: top 30 by demand (ADR 0020), only when this is the CV's target role
  let fit = null;
  if (cvSkills && cvTargetRole === roleId && roleId !== 0) {
    const top = skills.slice(0, 30); const tot = top.reduce((a, s) => a + s.demand, 0); const cov = top.filter(s => s.onCv).reduce((a, s) => a + s.demand, 0);
    fit = poolOk ? ok(cov / tot, pool.value) : thin(pool.value);
    if (fit.status === 'ok') { fit.covered = top.filter(s => s.onCv).length; fit.missing = top.filter(s => !s.onCv); }
  }
  const sal = SAL[roleId].map(([p25, p50, p75, n0], i) => { const n = Math.round(n0 * (stateKey === 'cold' ? .6 : 1)); return { key: i ? 'remote_italy' : 'italy_based', ...(n >= THRESHOLDS.salaries ? { status: 'ok', p25, p50, p75, n } : thin(n)) }; });
  const ttc = at('time_to_close_p50')[0];
  // scope comparison (derived at read time from pool_size across scopes)
  const scopePools = Object.fromEntries(SCOPES.map(s => [s, rowsFor(roleId, s, stateKey)]));
  const shareOf = s => scopePools[s].weeks.map((w, i) => { const a = scopePools[s].rows.find(r => r.metric === 'pool_size' && r.day === w); const g = scopePools.global.rows.find(r => r.metric === 'pool_size' && r.day === w); return { week: w, value: g && g.value >= THRESHOLDS.pool ? a.value / g.value : null }; });
  const days = []; for (let t = Date.parse(st.launch); t <= Date.parse(latest); t += DAY) days.push(iso(t));
  const marketDays = days.map(d => ({ day: d, completed_at: Date.parse(d) + 4 * 36e5, degraded_sources: OUTAGES.filter(o => o.day === d).flatMap(o => o.sources), metric_versions: { skill_demand: d >= VERSION_BREAK.day ? 2 : 1 } }));
  const outageWeeks = [...new Set(marketDays.filter(m => m.degraded_sources.length).map(m => mondayOf(m.day)))];
  const outageDetail = Object.fromEntries(outageWeeks.map(w => [w, [...new Set(marketDays.filter(m => mondayOf(m.day) === w).flatMap(m => m.degraded_sources))]]));
  const degradedDays = w => marketDays.filter(m => mondayOf(m.day) === w && m.degraded_sources.length).length;
  return {
    asOf: latest, launch: st.launch, historyDays, weeks,
    trendsReady: historyDays >= 30, deltaReady: historyDays >= 90,
    pool: gate(pool.value, pool.value, THRESHOLDS.pool),
    poolSeries: poolSeries,
    newJobs: weeks.map(w => { const r0 = rows.find(r => r.metric === 'new_jobs' && r.day === w); return { week: w, value: r0 ? r0.value : null, n: r0?.sample_size ?? 0, degraded: outageDetail[w] || [], degradedDays: degradedDays(w) }; }).filter((p, i) => !(i === 0 && p.value == null)),
    openJobs: series('open_jobs'),
    skills, fit,
    salary: sal,
    disclosed: gate(at('salary_disclosed_share')[0].value, pool.value, THRESHOLDS.pool),
    seniority: poolOk ? ['junior', 'mid', 'senior', 'lead', 'unknown'].map(b => ({ key: b, share: at('seniority_share', { bucket: b })[0].value })) : thin(pool.value),
    ttc: gate(ttc.value, ttc.sample_size, THRESHOLDS.closes),
    sources: roleId === 0 ? at('source_share').map(r => ({ key: r.bucket, share: r.value })) : rowsFor(0, scope, stateKey).rows.filter(r => r.metric === 'source_share' && r.day === latest).map(r => ({ key: r.bucket, share: r.value })),
    scopeShare: { remote: shareOf('remote'), italy: shareOf('italy') },
    scopeNow: Object.fromEntries(SCOPES.map(s => [s, scopePools[s].pool])),
    topRoles: ROLES.filter(r => r.id).map(r => ({ id: r.id, pool: Math.round(POOL[r.id][SCOPES.indexOf(scope)] * (stateKey === 'cold' ? .62 : stateKey === 'warm' ? .86 : 1)) })).sort((a, b) => b.pool - a.pool),
    breaks: weeks.includes(mondayOf(VERSION_BREAK.day)) && VERSION_BREAK.day > st.launch ? [{ week: mondayOf(VERSION_BREAK.day), day: VERSION_BREAK.day }] : [],
    outageWeeks, outageDetail,
    marketDays: marketDays.slice(-3),
  };
}
