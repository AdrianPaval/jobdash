// PROTOTYPE, THROWAWAY. "Prototype the CV builder" (issue 27). Opens from disk: PROTOTYPE-index.html.
// One round per question; ?round=N picks it (default 9), ?variant=X a variant, ◀ ▶ (or ← →) switch variants.
//   1 structure  A Sheets · B Paper* · C Split          2 plane       B1 Inspector · B2 Tray* · B3 Tabs
//   3 templates  T1 Letter* · T2 Sidebar · T3 Compact*  4 empty/no-CV N1 Plain sheet* · N2 Blank page  (?page=search|applynext|insights ?nocv=noactive)
//   5 notice     K1 Banner* · K2 In the plane · K3 On the page
//   6 export     X1 Proof sheet* · X2 Straight download · X3 Export dialog
//   7 sent CV    V1 Proof sheet · V2 Full page* (?gone=1)   8 needs repair R1 Raw text · R2 Readable list*
//   9 phone      P1 Read-mostly* · P2 Full editing  (?frame=phone shows a 390px frame)      * = picked
// Also: ?screen=list|editor ?cv=cv_en|cv_it|cv_fs ?lang=en|it ?theme=dark ?role=guest|member|owner ?proto=0
// State is in memory only. DEMO DATA (cv-mock.js, cv-nocv.js); strings in cv-i18n.js.
const M = MOCK;
const ROUNDS = { 1: [['A', 'Sheets'], ['B', 'Paper'], ['C', 'Split']], 2: [['B1', 'Inspector'], ['B2', 'Tray'], ['B3', 'Tabs']], 3: [['T1', 'Letter'], ['T2', 'Sidebar'], ['T3', 'Compact']], 4: [['N1', 'Plain sheet'], ['N2', 'Blank page']], 5: [['K1', 'Banner'], ['K2', 'In the plane'], ['K3', 'On the page']], 6: [['X1', 'Proof sheet'], ['X2', 'Straight download'], ['X3', 'Export dialog']], 7: [['V1', 'Proof sheet'], ['V2', 'Full page']], 8: [['R1', 'Raw text'], ['R2', 'Readable list']], 9: [['P1', 'Read-mostly'], ['P2', 'Full editing']] };
const q = new URLSearchParams(location.search);
const ROUND = ROUNDS[q.get('round')] ? +q.get('round') : 9;
const FRAME = q.get('frame') === 'phone';
const TPL_OF_VARIANT = { T1: 'letter', T2: 'sidebar', T3: 'compact' };
const VARIANTS = ROUNDS[ROUND];
const st = {
  variant: VARIANTS.some(v => v[0] === q.get('variant')) ? q.get('variant') : VARIANTS[0][0],
  lang: q.get('lang') === 'it' ? 'it' : 'en',
  theme: q.get('theme') === 'dark' ? 'dark' : 'light',
  role: ['guest', 'member', 'owner'].includes(q.get('role')) ? q.get('role') : 'guest',
  screen: q.get('screen') === 'list' ? 'list' : 'editor',
  cvId: q.get('cv') || 'cv_en',
  activeId: 'cv_en',
  cvs: M.clone(M.CVS),
  expanded: { experience: 'e1a9k2' },
  sel: q.get('sel') ? { kind: 'entry', section: q.get('sel').startsWith('p') ? 'projects' : 'experience', id: q.get('sel') } : null, // B: { kind:'entry'|'skills', section, id }
  tab: 'experience',    // C
  pane: 'preview',      // C
  scope: 'remote_italy_ok',
  toast: null, capMsg: null, dialog: null, previewOpen: false, roleNote: null,
  pk: { ctx: null, q: '', idx: 0 },
  dismissed: {}, savedAt: '18:40', focus: null, live: '',
};
if (q.get('proto') === '0') document.documentElement.classList.add('noproto');
// Round 4 starts with no CV (or CVs but none active), as a new member or owner would.
st.page = q.get('page') || 'cvs'; st.noCv = q.get('nocv') === 'noactive' ? 'noactive' : 'none';
if (ROUND === 5 && !q.get('cv')) st.cvId = 'cv_it';
if (ROUND >= 3) st.cvs.forEach(x => { x.template = 'letter'; });
// Round 7: a frozen snapshot (ADR 0026 §Snapshots). Round 8: a CV whose content fails validation after upgrading.
const SNAP = (() => { const src = M.clone(M.CVS.find(x => x.id === 'cv_en')); return { id: 'snap_1', cvId: 'cv_en', cvName: src.name, targetRole: { roleId: 1, label: 'Frontend developer' }, language: 'en', template: 'letter', templateOptions: { techLine: true, skillYears: false }, content: src.content, skills: src.skills, createdAt: '2026-12-20', job: 'Senior frontend engineer', company: 'Brightwave', status: 'Applied' }; })();
st.cvGone = q.get('gone') === '1';
if (ROUND === 8) {
  const raw = { basics: { fullName: 'Alex Rossi', headline: 'Backend developer, Node and PostgreSQL', email: 'alex.rossi@example.com', phone: null, location: { city: 'Turin', country: 'Italy' }, links: [] }, summary: 'Backend developer who likes boring, well-tested systems.',
    experience: [{ id: 'x1', role: 'Backend developer', organisation: 'Nimbus Logistics', start: 'spring 2021', end: null, location: 'Milan', description: null, highlights: ['Cut the nightly import from 40 to 6 minutes.', 'Moved billing to PostgreSQL row-level security.'], skillIds: [12, 30] }],
    education: [{ id: 'd1', qualification: 'BSc Computer Science', institution: 'University of Turin', start: '2014', end: '2018' }], projects: [], certifications: [], privacyConsent: false };
  st.cvs.push({ id: 'cv_bad', name: 'Backend · EN', language: 'en', targetRoleId: 2, template: 'letter', templateOptions: { techLine: true, skillYears: false }, clonedFrom: null, createdAt: '2026-03-02T10:00:00Z', updatedAt: '2026-11-14T18:22:00Z',
    needsRepair: { path: 'experience.0.start', value: 'spring 2021', why: { en: 'not a month or a year (expected like 2021-04 or 2021)', it: 'non è un mese né un anno (atteso come 2021-04 o 2021)' } }, raw, content: null, skills: [{ skillId: 12, years: 4, level: null }] });
  if (!q.get('cv')) st.cvId = 'cv_bad';
}
if (ROUND === 6) { st.cvs.find(x => x.id === 'cv_fs').content.basics.fullName = null; }
if (ROUND === 4) { if (!q.get('role')) st.role = 'member'; st.screen = 'list'; st.activeId = null; if (st.noCv === 'none') st.cvs = []; }

// ===================== helpers =====================
const t = () => T[st.lang];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cv = () => st.override || st.cvs.find(c => c.id === st.cvId) || st.cvs[0];
const byId = id => st.cvs.find(c => c.id === id);
const roleName = (id, lang = st.lang) => (M.ROLES.find(r => r.id === id) || {})[lang] || '';
const skillName = (id, lang) => { const s = M.SKILL[id]; return s ? s[lang || cv().language] : '?'; };
const nf = () => new Intl.NumberFormat(st.lang === 'it' ? 'it-IT' : 'en-GB');
const pct = v => new Intl.NumberFormat(st.lang === 'it' ? 'it-IT' : 'en-GB', { style: 'percent', maximumFractionDigits: 0 }).format(v);
const cap = () => M.CAPS[st.role];
function fmtYM(ym, lang) {
  if (!ym) return '';
  if (/^\d{4}$/.test(ym)) return ym;
  const [y, m] = ym.split('-').map(Number);
  return new Intl.DateTimeFormat(lang === 'it' ? 'it-IT' : 'en-GB', { month: 'short', year: 'numeric', timeZone: 'Europe/Rome' }).format(Date.UTC(y, m - 1, 15)).replace('.', '');
}
const fmtRange = (s, e, lang, ongoing = true) => `${fmtYM(s, lang) || '…'} – ${e ? fmtYM(e, lang) : ongoing ? PRINT[lang].present : '…'}`;
function fmtEdited(iso) {
  const d = new Date(iso);
  return new Intl.DateTimeFormat(st.lang === 'it' ? 'it-IT' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' }).format(d).replace('.', '');
}

// Lucide icons
const P = {
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  queue: '<path d="M10 12h11"/><path d="M10 18h11"/><path d="M10 6h11"/><path d="M4 10h2"/><path d="M4 6h1v4"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  chart: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  check: '<path d="M20 6 9 17l-5-5"/>', x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  up: '<path d="m18 15-6-6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', chev: '<path d="m9 18 6-6-6-6"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>', trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>', arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>', info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  sort: '<path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="M11 4h10"/><path d="M11 8h7"/><path d="M11 12h4"/>',
  languages: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
  sparkle: '<path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2Z"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
};
const ic = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

// ===================== the domain (ADR 0026, as pure functions over the mock) =====================
const SECTIONS = {
  experience: { title: 'secExperience', add: 'addExperience', max: 'experience', blank: () => ({ id: M.newId(), role: null, organisation: null, location: null, start: null, end: null, description: null, highlights: [], skillIds: [] }) },
  education: { title: 'secEducation', add: 'addEducation', max: 'education', blank: () => ({ id: M.newId(), qualification: null, institution: null, start: null, end: null, notes: null }) },
  projects: { title: 'secProjects', add: 'addProject', max: 'projects', blank: () => ({ id: M.newId(), name: null, role: null, url: null, start: null, end: null, description: null, highlights: [], skillIds: [] }) },
  certifications: { title: 'secCerts', add: 'addCert', max: 'certifications', blank: () => ({ id: M.newId(), name: null, issuer: null, issued: null, url: null }) },
};
const entryTitle = (sec, e) => ({ experience: [e.role, e.organisation], education: [e.qualification, e.institution], projects: [e.name, e.role], certifications: [e.name, e.issuer] }[sec]).filter(Boolean).join(' · ') || t().untitled;
const monthIdx = (ym, isEnd) => { if (!ym) return null; const [y, m] = ym.split('-').map(Number); return y * 12 + ((m || (isEnd ? 12 : 1)) - 1); };
function suggestYears(c, skillId) {
  const ranges = c.content.experience.filter(e => e.skillIds.includes(skillId) && e.start).map(e => [monthIdx(e.start), e.end ? monthIdx(e.end, true) : monthIdx(M.TODAY)]);
  if (!ranges.length) return null;
  ranges.sort((a, b) => a[0] - b[0]);
  let months = 0, [s, e] = ranges[0];
  for (const [a, b] of ranges.slice(1)) { if (a <= e + 1) e = Math.max(e, b); else { months += e - s + 1; [s, e] = [a, b]; } }
  months += e - s + 1;
  return { years: Math.max(0, Math.round(months / 12)), roles: ranges.length };
}
const usedIn = (c, id) => ({ roles: c.content.experience.filter(e => e.skillIds.includes(id)).length, projects: c.content.projects.filter(e => e.skillIds.includes(id)).length });
function completeness(c) {
  const T0 = t(), w = [], b = c.content.basics;
  if (!b.fullName) w.push({ path: 'basics.fullName', msg: T0.warnName, sec: 'basics' });
  if (!b.email && !b.phone) w.push({ path: 'basics.email', msg: T0.warnContact, sec: 'basics' });
  c.content.experience.forEach(e => { if (!e.role) w.push({ path: `experience.${e.id}.role`, msg: T0.warnRole, sec: 'experience', id: e.id }); if (!e.organisation) w.push({ path: `experience.${e.id}.organisation`, msg: T0.warnOrg, sec: 'experience', id: e.id }); if (!e.start) w.push({ path: `experience.${e.id}.start`, msg: T0.warnStart, sec: 'experience', id: e.id }); });
  c.content.education.forEach(e => { if (!e.qualification) w.push({ path: `education.${e.id}.qualification`, msg: T0.warnQual, sec: 'education', id: e.id }); });
  return w;
}
const warnFor = (c, path) => completeness(c).find(w => w.path === path);
function fitFor(c, scope) {
  if (!c.targetRoleId) return { status: 'norole' };
  const m = M.marketFor(c.targetRoleId, scope);
  if (m.status !== 'ok') return m;
  const have = new Set(c.skills.filter(s => !M.SKILL[s.skillId].retired).map(s => s.skillId));
  const top = m.rows.slice(0, 30);
  const total = top.reduce((a, r) => a + r.demand, 0), got = top.filter(r => have.has(r.skillId)).reduce((a, r) => a + r.demand, 0);
  return { status: 'ok', pool: m.pool, value: got / total, covered: top.filter(r => have.has(r.skillId)), gaps: top.filter(r => !have.has(r.skillId)), rows: m.rows };
}
const demandOf = (c, id) => { if (!c.targetRoleId) return null; const m = M.marketFor(c.targetRoleId, st.scope); return m.status === 'ok' ? m.rows.find(r => r.skillId === id) || null : null; };

// paths: "basics.fullName", "basics.location.city", "summary", "experience.<id>.role", "experience.<id>.highlights.<i>", "basics.links.<id>.url"
function getPath(c, path) {
  const p = path.split('.');
  if (SECTIONS[p[0]] || (p[0] === 'basics' && p[1] === 'links')) {
    const list = p[0] === 'basics' ? c.content.basics.links : c.content[p[0]], off = p[0] === 'basics' ? 1 : 0;
    const e = list.find(x => x.id === p[1 + off]); if (!e) return undefined;
    return p[3 + off] != null ? e[p[2 + off]][+p[3 + off]] : e[p[2 + off]];
  }
  return p.reduce((o, k) => o?.[k], c.content);
}
function setPath(c, path, v) {
  const p = path.split('.');
  if (SECTIONS[p[0]] || (p[0] === 'basics' && p[1] === 'links')) {
    const list = p[0] === 'basics' ? c.content.basics.links : c.content[p[0]], off = p[0] === 'basics' ? 1 : 0;
    const e = list.find(x => x.id === p[1 + off]); if (!e) return;
    if (p[3 + off] != null) e[p[2 + off]][+p[3 + off]] = v; else e[p[2 + off]] = v;
    return;
  }
  let o = c.content; for (const k of p.slice(0, -1)) o = o[k]; o[p[p.length - 1]] = v;
}
const fid = path => 'f-' + path.replace(/[^a-zA-Z0-9]+/g, '-');

// ===================== operations (each one is a core/cv call in production) =====================
function touch(c) { c.updatedAt = new Date().toISOString(); }
function addEntry(sec) {
  const c = cv(), list = c.content[sec];
  if (list.length >= M.LIMITS[SECTIONS[sec].max]) return;
  const e = SECTIONS[sec].blank(); list.push(e); touch(c);
  st.expanded[sec] = e.id; st.sel = { kind: 'entry', section: sec, id: e.id };
  const first = { experience: 'role', education: 'qualification', projects: 'name', certifications: 'name' }[sec];
  st.focus = '#' + fid(`${sec}.${e.id}.${first}`);
  st.live = '';
}
function removeEntry(sec, id) {
  const c = cv(), list = c.content[sec], i = list.findIndex(e => e.id === id), e = list[i];
  list.splice(i, 1); touch(c);
  st.toast = { msg: t().removed(entryTitle(sec, e)), undo: { sec, i, e } };
  const next = list[i] || list[i - 1];
  st.focus = next ? `[data-entry="${next.id}"] .ehead-btn, [data-entry="${next.id}"] [data-focus-entry]` : `[data-act="add"][data-sec="${sec}"]`;
  if (st.sel && st.sel.id === id) st.sel = null;
}
function moveEntry(sec, id, d) {
  const list = cv().content[sec], i = list.findIndex(e => e.id === id), j = i + d;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]]; touch(cv());
  st.live = t().moved(j + 1, list.length);
  const keep = (d < 0 && j > 0) || (d > 0 && j < list.length - 1);
  st.focus = `[data-entry="${id}"] [data-act="move"][data-d="${keep ? d : -d}"]`;
}
function sortByDate(sec) {
  const key = e => monthIdx(e.end, true) ?? 1e9, key2 = e => monthIdx(e.start) ?? 0;
  cv().content[sec].sort((a, b) => (key(b) - key(a)) || (key2(b) - key2(a))); touch(cv()); st.live = t().sorted;
}
function addSkill(id, ctx) {
  const c = cv(); if (!c.skills.some(s => s.skillId === id)) {
    if (c.skills.length >= M.LIMITS.cvSkills) return;
    c.skills.push({ skillId: id, years: null, level: M.SKILL[id].cat === 'spoken' ? null : null });
  }
  if (ctx && ctx.startsWith('tag:')) { const [, sec, eid] = ctx.split(':'); const e = c.content[sec].find(x => x.id === eid); if (e && !e.skillIds.includes(id) && e.skillIds.length < M.LIMITS.skillIds) e.skillIds.push(id); }
  touch(c); st.live = t().added(skillName(id));
}
function removeSkill(id) {
  const c = cv(); c.skills = c.skills.filter(s => s.skillId !== id);
  ['experience', 'projects'].forEach(sec => c.content[sec].forEach(e => { e.skillIds = e.skillIds.filter(x => x !== id); })); touch(c);
}
function untag(sec, eid, id) { const e = cv().content[sec].find(x => x.id === eid); e.skillIds = e.skillIds.filter(x => x !== id); touch(cv()); }
function setRole(roleId) {
  const c = cv(); c.targetRoleId = roleId || null;
  if (roleId && !c.content.basics.headline) { c.content.basics.headline = roleName(roleId, c.language); st.roleNote = c.id; }
  touch(c);
}
function newCv(o = {}) {
  if (st.cvs.length >= cap()) { st.capMsg = 'new'; return; }
  const lang = o.language || st.lang, role = o.roleId || null;
  const c = { id: 'cv_' + M.newId(), name: o.name || (role ? `${roleName(role, st.lang)} · ${lang.toUpperCase()}` : (st.lang === 'it' ? 'CV senza titolo' : 'Untitled CV')), language: lang, targetRoleId: role, templateOptions: { techLine: true, skillYears: false }, template: 'letter', clonedFrom: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    content: { basics: { fullName: null, headline: role ? roleName(role, lang) : null, email: null, phone: null, location: { city: null, country: null }, links: [] }, summary: null, experience: [], education: [], projects: [], certifications: [], privacyConsent: lang === 'it' }, skills: [] };
  st.cvs.unshift(c); if (!st.activeId) { st.activeId = c.id; st.toast = { msg: t().nowActive(c.name) }; }
  st.cvId = c.id; st.screen = 'editor'; st.focus = '#' + fid('basics.fullName');
}
function doClone({ name, roleId, language }) {
  if (st.cvs.length >= cap()) { st.capMsg = 'clone'; st.dialog = null; return; }
  const src = cv(), now = new Date().toISOString();
  const c = { ...M.clone(src), id: 'cv_' + M.newId(), name, targetRoleId: roleId || null, language, clonedFrom: src.id, createdAt: now, updatedAt: now };
  st.cvs.unshift(c); if (!st.activeId) st.activeId = c.id;
  st.dialog = null; st.toast = { msg: t().cloned(name), makeActive: c.id }; st.cvId = c.id; st.screen = 'editor';
}
function deleteCv(id) {
  const gone = byId(id); st.cvs = st.cvs.filter(c => c.id !== id);
  st.cvs.forEach(c => { if (c.clonedFrom === id) c.clonedFrom = null; });
  let succ = null;
  if (st.activeId === id) {
    const pool = [...st.cvs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    succ = pool.find(c => c.language === gone.language) || pool[0] || null; st.activeId = succ ? succ.id : null;
  }
  st.toast = { msg: t().deleted(gone.name, succ && succ.name) }; st.dialog = null;
  if (st.cvId === id) { st.cvId = (st.cvs[0] || {}).id; st.screen = 'list'; }
}
const translateNotice = c => { const src = byId(c.clonedFrom); return src && src.language !== c.language && c.updatedAt === c.createdAt && !st.dismissed[c.id] ? src : null; };

// ===================== shared components =====================
function field({ path, label, max, area, help, ph, type = 'text', cls = '', paper = false, rows }) {
  const c = cv(), v = getPath(c, path) ?? '', id = fid(path), w = warnFor(c, path), near = max && String(v).length >= max * .8;
  const ctl = area
    ? `<textarea id="${id}" data-path="${path}" ${max ? `maxlength="${max}"` : ''} rows="${rows || 3}" placeholder="${esc(ph || '')}" ${w ? `aria-describedby="${id}-w"` : ''}>${esc(v)}</textarea>`
    : `<input id="${id}" data-path="${path}" type="${type}" ${max ? `maxlength="${max}"` : ''} value="${esc(v)}" placeholder="${esc(ph || '')}" ${w ? `aria-describedby="${id}-w"` : ''} autocomplete="off">`;
  return `<div class="fld ${cls}"><div class="fl"><label for="${id}">${esc(label)}</label>${max ? `<span class="cc ${near ? 'on' : ''} ${String(v).length >= max ? 'max' : ''}" id="${id}-c" aria-live="polite">${near ? esc(t().counter(nf().format(String(v).length), nf().format(max))) : ''}</span>` : ''}</div>${ctl}
    ${w ? `<p class="warn" id="${id}-w">${ic('alert', 'i s')}${esc(w.msg)}</p>` : help ? `<p class="help">${esc(help)}</p>` : ''}</div>`;
}
function dateField(sec, e, key, label) {
  return field({ path: `${sec}.${e.id}.${key}`, label, ph: st.lang === 'it' ? 'es. 2022-03' : 'e.g. 2022-03', cls: 'date' });
}
function ongoingBox(sec, e) {
  const lbl = { experience: t().ongoing, education: t().ongoingStudy, projects: t().ongoingProject }[sec];
  return `<label class="chk"><input type="checkbox" data-act="ongoing" data-sec="${sec}" data-id="${e.id}" ${e.end == null ? 'checked' : ''}><span>${esc(lbl)}</span></label>`;
}
function highlights(sec, e) {
  const T0 = t();
  return `<div class="fld"><div class="fl"><span class="flbl">${esc(T0.highlights)}</span><span class="cc on">${e.highlights.length} / ${M.LIMITS.highlights}</span></div>
    <ul class="hls">${e.highlights.map((h, i) => `<li><span class="bul" aria-hidden="true">•</span>${field({ path: `${sec}.${e.id}.highlights.${i}`, label: `${T0.highlights} ${i + 1}`, max: M.LIMITS.highlight, area: true, rows: 2, cls: 'hl' })}<button class="ib" data-act="rmhl" data-sec="${sec}" data-id="${e.id}" data-i="${i}" aria-label="${esc(T0.remove)} ${i + 1}">${ic('x', 'i s')}</button></li>`).join('')}</ul>
    ${e.highlights.length < M.LIMITS.highlights ? `<button class="btn sm ghost" data-act="addhl" data-sec="${sec}" data-id="${e.id}">${ic('plus', 'i s')}${esc(T0.addHighlight)}</button>` : ''}</div>`;
}
function tagEditor(sec, e) {
  const c = cv(), T0 = t(), ctx = `tag:${sec}:${e.id}`;
  return `<div class="fld"><div class="fl"><span class="flbl">${esc(T0.tags)}</span><span class="cc on">${e.skillIds.length} / ${M.LIMITS.skillIds}</span></div>
    <div class="tags">${e.skillIds.map(id => `<span class="c ok tag">${ic('check', 'i s')}${esc(skillName(id))}${M.SKILL[id].retired ? `<span class="ret">${esc(T0.retired)}</span>` : ''}<button class="tx" data-act="untag" data-sec="${sec}" data-id="${e.id}" data-skill="${id}" aria-label="${esc(T0.remove)} ${esc(skillName(id))}">${ic('x', 'i s')}</button></span>`).join('')}</div>
    ${picker(ctx, T0.addTag, true)}</div>`;
}
function entryFields(sec, e) {
  const T0 = t(), L = M.LIMITS;
  if (sec === 'experience') return `<div class="g2">${field({ path: `experience.${e.id}.role`, label: T0.role, max: L.text120 })}${field({ path: `experience.${e.id}.organisation`, label: T0.organisation, max: L.text120 })}</div>
    <div class="g3">${dateField(sec, e, 'start', T0.start)}${e.end != null ? dateField(sec, e, 'end', T0.end) : `<div class="fld date"><div class="fl"><span class="flbl">${esc(T0.end)}</span></div><div class="present">${esc(PRINT[cv().language].present)}</div></div>`}${field({ path: `experience.${e.id}.location`, label: T0.location, max: L.location })}</div>
    ${ongoingBox(sec, e)}${field({ path: `experience.${e.id}.description`, label: T0.description, max: L.description, area: true, rows: 2 })}${highlights(sec, e)}${tagEditor(sec, e)}`;
  if (sec === 'education') return `<div class="g2">${field({ path: `education.${e.id}.qualification`, label: T0.qualification, max: L.text120 })}${field({ path: `education.${e.id}.institution`, label: T0.institution, max: L.text120 })}</div>
    <div class="g3">${dateField(sec, e, 'start', T0.start)}${dateField(sec, e, 'end', T0.end)}</div>${field({ path: `education.${e.id}.notes`, label: T0.notes, max: L.description, area: true, rows: 2 })}`;
  if (sec === 'projects') return `<div class="g2">${field({ path: `projects.${e.id}.name`, label: T0.projectName, max: L.text120 })}${field({ path: `projects.${e.id}.role`, label: T0.projectRole, max: L.text120 })}</div>
    <div class="g3">${dateField(sec, e, 'start', T0.start)}${e.end != null ? dateField(sec, e, 'end', T0.end) : `<div class="fld date"><div class="fl"><span class="flbl">${esc(T0.end)}</span></div><div class="present">${esc(PRINT[cv().language].present)}</div></div>`}${field({ path: `projects.${e.id}.url`, label: T0.projectUrl, max: 500, type: 'url' })}</div>
    ${ongoingBox(sec, e)}${field({ path: `projects.${e.id}.description`, label: T0.description, max: L.description, area: true, rows: 2 })}${highlights(sec, e)}${tagEditor(sec, e)}`;
  return `<div class="g2">${field({ path: `certifications.${e.id}.name`, label: T0.certName, max: L.text120 })}${field({ path: `certifications.${e.id}.issuer`, label: T0.issuer, max: L.text120 })}</div>
    <div class="g3">${field({ path: `certifications.${e.id}.issued`, label: T0.issued, cls: 'date', ph: st.lang === 'it' ? 'es. 2021-09' : 'e.g. 2021-09' })}${field({ path: `certifications.${e.id}.url`, label: T0.url, max: 500, type: 'url' })}</div>`;
}
// A collapsible entry list with reorder arrows (A and C).
function entryList(sec) {
  const c = cv(), T0 = t(), list = c.content[sec], max = M.LIMITS[SECTIONS[sec].max], ws = completeness(c);
  const rows = list.map((e, i) => {
    const open = st.expanded[sec] === e.id, n = ws.filter(w => w.id === e.id).length;
    const dates = sec === 'certifications' ? fmtYM(e.issued, c.language) : fmtRange(e.start, e.end, c.language, sec !== 'education');
    return `<li class="entry ${open ? 'open' : ''}" data-entry="${e.id}" data-sec="${sec}">
      <div class="ehead">
        <button class="ehead-btn" data-act="expand" data-sec="${sec}" data-id="${e.id}" aria-expanded="${open}" aria-controls="eb-${e.id}">${ic('chev', 'i s xi')}<span class="et" id="sum-${e.id}">${esc(entryTitle(sec, e))}</span><span class="ed">${esc(dates)}</span>${n ? `<span class="wn">${ic('alert', 'i s')}${n}</span>` : ''}</button>
        <span class="eacts"><button class="arr" data-act="move" data-sec="${sec}" data-id="${e.id}" data-d="-1" aria-label="${esc(T0.moveUp)}: ${esc(entryTitle(sec, e))}" ${i === 0 ? 'disabled' : ''}>${ic('up', 'i s')}</button><button class="arr" data-act="move" data-sec="${sec}" data-id="${e.id}" data-d="1" aria-label="${esc(T0.moveDown)}: ${esc(entryTitle(sec, e))}" ${i === list.length - 1 ? 'disabled' : ''}>${ic('down', 'i s')}</button><button class="arr" data-act="rm" data-sec="${sec}" data-id="${e.id}" aria-label="${esc(T0.remove)}: ${esc(entryTitle(sec, e))}">${ic('trash', 'i s')}</button></span>
      </div>
      ${open ? `<div class="ebody" id="eb-${e.id}">${entryFields(sec, e)}</div>` : ''}</li>`;
  }).join('');
  return `<ol class="entries">${rows}</ol>
    <div class="secfoot">${list.length < max ? `<button class="btn sm" data-act="add" data-sec="${sec}">${ic('plus', 'i s')}${esc(T0[SECTIONS[sec].add])}</button>` : ''}
    ${list.length > 1 && sec !== 'certifications' ? `<button class="btn sm ghost" data-act="sortdate" data-sec="${sec}">${ic('sort', 'i s')}${esc(T0.sortByDate)}</button>` : ''}
    <span class="meta">${esc(T0.skillCount(list.length, max))}${list.length > 1 ? ` · ${esc(T0.reorderHint)}` : ''}</span></div>`;
}
function basicsFields() {
  const T0 = t(), L = M.LIMITS, b = cv().content.basics;
  return `<div class="g2">${field({ path: 'basics.fullName', label: T0.fullName, max: L.fullName })}${field({ path: 'basics.headline', label: T0.headline, max: L.headline, help: st.roleNote === cv().id ? T0.headlineFilled : T0.headlineHelp })}</div>
    <div class="g2">${field({ path: 'basics.email', label: T0.email, max: 254, type: 'email' })}${field({ path: 'basics.phone', label: T0.phone, max: 40, type: 'tel' })}</div>
    <div class="g2">${field({ path: 'basics.location.city', label: T0.city, max: L.location })}<div class="fld"><div class="fl"><label for="f-country">${esc(T0.country)}</label></div><select id="f-country" data-path="basics.location.country">${[['IT', 'Italia', 'Italy'], ['ES', 'España', 'Spain'], ['DE', 'Deutschland', 'Germany'], ['GB', 'Regno Unito', 'United Kingdom']].map(([k, it, en]) => `<option value="${k}" ${b.location.country === k ? 'selected' : ''}>${st.lang === 'it' ? it : en}</option>`).join('')}</select></div></div>
    <div class="fld"><div class="fl"><span class="flbl">${esc(T0.links)}</span><span class="cc on">${b.links.length} / ${L.links}</span></div>
      ${b.links.map(l => `<div class="g2 link">${field({ path: `basics.links.${l.id}.label`, label: T0.linkLabel, max: 40 })}${field({ path: `basics.links.${l.id}.url`, label: T0.url, max: 500, type: 'url' })}</div>`).join('')}
      ${b.links.length < L.links ? `<button class="btn sm ghost" data-act="addlink">${ic('plus', 'i s')}${esc(T0.addLink)}</button>` : ''}</div>`;
}
function summaryField() { return field({ path: 'summary', label: t().secSummary, max: M.LIMITS.summary, area: true, rows: 5 }); }

// Skill picker: a combobox over EN + IT labels and aliases (ADR 0017). ctx "cv" adds a CV skill; "tag:<sec>:<id>" tags an entry.
function pickerResults(ctx) {
  const c = cv(), qq = st.pk.ctx === ctx ? st.pk.q.trim().toLowerCase() : '';
  if (!qq) return [];
  const have = new Set(c.skills.map(s => s.skillId));
  const score = s => { const names = [s.en, s.it, ...s.aliases].map(x => x.toLowerCase()); if (names.some(n => n === qq)) return 0; if (names.some(n => n.startsWith(qq))) return 1; if (names.some(n => n.includes(qq))) return 2; return 9; };
  let res = M.SKILLS.filter(s => !s.retired).map(s => ({ s, k: score(s) })).filter(x => x.k < 9);
  if (ctx.startsWith('tag:')) { const [, sec, eid] = ctx.split(':'); const e = c.content[sec].find(x => x.id === eid); res = res.filter(x => !e.skillIds.includes(x.s.id) && x.s.cat !== 'spoken'); res.sort((a, b) => (have.has(b.s.id) - have.has(a.s.id)) || a.k - b.k); }
  else res.sort((a, b) => a.k - b.k);
  return res.slice(0, 7).map(x => ({ ...x.s, have: have.has(x.s.id), via: [x.s.en, x.s.it].some(n => n.toLowerCase().includes(qq)) ? null : x.s.aliases.find(a => a.toLowerCase().includes(qq)) }));
}
function picker(ctx, label, small) {
  const T0 = t(), on = st.pk.ctx === ctx, res = on ? pickerResults(ctx) : [], id = 'pk-' + ctx.replace(/[^a-z0-9]/gi, '-');
  const c = cv(), other = c.language === 'it' ? 'en' : 'it';
  return `<div class="pk ${small ? 'sm' : ''}"><label class="${small ? 'sr' : 'flbl'}" for="${id}">${esc(label)}</label>
    <div class="pkin">${ic('search', 'i s')}<input id="${id}" role="combobox" aria-expanded="${on && st.pk.q ? 'true' : 'false'}" aria-controls="${id}-lb" aria-autocomplete="list" ${on && res.length ? `aria-activedescendant="${id}-o${st.pk.idx}"` : ''} data-pk="${ctx}" value="${on ? esc(st.pk.q) : ''}" placeholder="${esc(small ? label : T0.pickerPh)}" autocomplete="off"></div>
    ${on && st.pk.q ? `<ul class="lb" role="listbox" id="${id}-lb">${res.length ? res.map((s, i) => {
      const d = demandOf(c, s.id);
      return `<li role="option" id="${id}-o${i}" aria-selected="${i === st.pk.idx}" data-pick="${s.id}" data-ctx="${ctx}"><span class="on1">${esc(s[c.language])}</span>${s[other] !== s[c.language] ? `<span class="on2">${esc(s[other])}</span>` : ''}${s.via ? `<span class="on2">“${esc(s.via)}”</span>` : ''}
        <span class="om">${s.have ? `<span class="c ok xs">${ic('check', 'i s')}${esc(T0.onCvAlready)}</span>` : d ? esc(T0.askedIn(pct(d.asked))) : ''}</span></li>`;
    }).join('') : `<li class="none" role="presentation">${esc(T0.noMatch(st.pk.q))}</li>`}</ul>` : ''}</div>`;
}
function demandCell(c, id) {
  const d = demandOf(c, id), T0 = t();
  if (!c.targetRoleId) return '<span class="meta">—</span>';
  if (!d) return `<span class="meta">${esc(T0.notInTop)}</span>`;
  return `<span class="dm" title="${esc(T0.demandFor(roleName(c.targetRoleId)))}"><svg class="mbar" viewBox="0 0 60 8" aria-hidden="true"><rect x="0" y="0" width="60" height="8" rx="2" class="mb-bg"/><rect x="0" y="0" width="${Math.max(1, d.required * 60)}" height="8" rx="2" class="m-req"/><rect x="${d.required * 60}" y="0" width="${Math.max(0, (d.asked - d.required) * 60)}" height="8" class="m-opt"/></svg><b>${pct(d.asked)}</b>${d.rank <= 30 ? `<span class="t30">${esc(T0.top30)}</span>` : ''}</span>`;
}
function skillRows(spoken) {
  const c = cv(), T0 = t();
  const list = c.skills.filter(s => (M.SKILL[s.skillId].cat === 'spoken') === spoken)
    .sort((a, b) => ((demandOf(c, b.skillId) || {}).demand || 0) - ((demandOf(c, a.skillId) || {}).demand || 0) || skillName(a.skillId).localeCompare(skillName(b.skillId)));
  if (spoken) return `<table class="skt"><thead><tr><th>${esc(T0.languagesH)}</th><th>${esc(T0.level)}</th><th>${c.targetRoleId ? esc(T0.demandFor(roleName(c.targetRoleId))) : ''}</th><th><span class="sr">${esc(T0.colActions)}</span></th></tr></thead><tbody>
    ${list.map(s => `<tr><td><b>${esc(skillName(s.skillId))}</b></td><td><select data-act="level" data-skill="${s.skillId}" aria-label="${esc(T0.level)}: ${esc(skillName(s.skillId))}"><option value="">—</option>${['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'native'].map(l => `<option value="${l}" ${s.level === l ? 'selected' : ''}>${l === 'native' ? esc(T0.native) : l}</option>`).join('')}</select></td><td>${demandCell(c, s.skillId)}</td><td class="r"><button class="ib" data-act="rmskill" data-skill="${s.skillId}" aria-label="${esc(T0.removeSkill(skillName(s.skillId)))}">${ic('x', 'i s')}</button></td></tr>`).join('')}</tbody></table>`;
  return `<table class="skt"><thead><tr><th>${esc(T0.skillsH)}</th><th>${esc(T0.years)}</th><th>${c.targetRoleId ? esc(T0.demandFor(roleName(c.targetRoleId))) : ''}</th><th><span class="sr">${esc(T0.colActions)}</span></th></tr></thead><tbody>
    ${list.map(s => {
      const u = usedIn(c, s.skillId), sg = suggestYears(c, s.skillId), sk = M.SKILL[s.skillId];
      return `<tr><td><span class="c ok">${ic('check', 'i s')}${esc(skillName(s.skillId))}</span>${sk.retired ? ` <span class="ret" title="${esc(T0.retiredHelp)}">${esc(T0.retired)}</span>` : ''}
          <div class="meta">${u.roles || u.projects ? `${esc(T0.usedPrefix)} ${esc(T0.usedIn(u.roles, u.projects))}` : esc(T0.notTagged)}</div></td>
        <td class="yr"><span class="yin"><input type="number" min="0" max="40" inputmode="numeric" data-act="years" data-skill="${s.skillId}" value="${s.years ?? ''}" aria-label="${esc(T0.yearsAria(skillName(s.skillId)))}"><span class="meta">${esc(T0.y)}</span></span>
          ${sg && sg.years !== s.years ? `<button class="sug" data-act="suggest" data-skill="${s.skillId}" data-v="${sg.years}">${esc(T0.suggest(sg.years, sg.roles))}</button>` : ''}</td>
        <td>${demandCell(c, s.skillId)}</td>
        <td class="r"><button class="ib" data-act="rmskill" data-skill="${s.skillId}" aria-label="${esc(T0.removeSkill(skillName(s.skillId)))}. ${esc(T0.removeSkillNote(u.roles + u.projects))}">${ic('x', 'i s')}</button></td></tr>`;
    }).join('')}</tbody></table>`;
}
function skillsBlock() {
  const c = cv(), T0 = t();
  return `<div class="skhead">${picker('cv', T0.addSkill)}<span class="meta">${esc(T0.skillCount(c.skills.length, M.LIMITS.cvSkills))}</span>
      <span class="later" title="P4">${ic('sparkle', 'i s')}${st.lang === 'it' ? 'Suggerisci competenze dalla mia esperienza' : 'Suggest skills from my experience'} · ${esc(T0.soon)}</span></div>
    ${skillRows(false)}${skillRows(true)}`;
}
function roleSelect(id, cls = '') {
  const c = cv(), T0 = t();
  return `<select id="${id}" class="${cls}" data-act="role" aria-describedby="${id}-h"><option value="">${esc(T0.noRolePick)}</option>${M.ROLES.map(r => `<option value="${r.id}" ${c.targetRoleId === r.id ? 'selected' : ''}>${esc(r[st.lang])}</option>`).join('')}</select>`;
}
function settingsFields() {
  const c = cv(), T0 = t();
  return `<div class="g2"><div class="fld"><div class="fl"><label for="f-name">${esc(T0.cvName)}</label></div><input id="f-name" data-cvfield="name" maxlength="80" value="${esc(c.name)}"><p class="help">${esc(T0.cvNameHelp)}</p></div>
      <div class="fld"><div class="fl"><label for="f-role">${esc(T0.targetRole)}</label></div>${roleSelect('f-role')}<p class="help" id="f-role-h">${esc(T0.targetHelp)}</p></div></div>
    <div class="g2"><div class="fld"><div class="fl"><label for="f-lang">${esc(T0.cvLang)}</label></div><select id="f-lang" data-act="cvlang"><option value="en" ${c.language === 'en' ? 'selected' : ''}>${esc(T0.english)}</option><option value="it" ${c.language === 'it' ? 'selected' : ''}>${esc(T0.italian)}</option></select><p class="help">${esc(T0.langNote)}</p></div>
      <div class="fld"><div class="fl"><label for="f-tpl">${esc(T0.template)}</label></div><select id="f-tpl" data-act="tpl">${Object.entries(TEMPLATES).filter(([k]) => ROUND < 4 || k !== 'sidebar').map(([k, v]) => `<option value="${k}" ${tplOf(c) === k ? 'selected' : ''}>${esc(v[st.lang])}</option>`).join('')}</select></div></div>
    <label class="chk"><input type="checkbox" data-act="topt" data-k="techLine" ${optsOf(c).techLine ? 'checked' : ''}><span>${st.lang === 'it' ? 'Riga “Tecnologie” sotto ogni esperienza e progetto' : '“Tech:” line under each job and project'}</span></label><br>
    <label class="chk"><input type="checkbox" data-act="topt" data-k="skillYears" ${optsOf(c).skillYears ? 'checked' : ''}><span>${st.lang === 'it' ? 'Anni accanto alle competenze (“React · 4 anni”)' : 'Years next to skills (“React · 4 y”)'}</span></label><br>
    <label class="chk"><input type="checkbox" data-act="privacy" ${c.content.privacyConsent ? 'checked' : ''}><span>${esc(T0.privacy)}</span></label><p class="help" style="margin-left:26px">${esc(T0.privacyHelp)}</p>`;
}
// Market-fit card (ADR 0020), consistent with the insights page's card.
function fitCard(mode = 'full') {
  const c = cv(), T0 = t(), f = fitFor(c, st.scope);
  if (f.status === 'norole') return `<section class="panel fitc" aria-labelledby="fit-h"><h2 id="fit-h" class="ph2">${esc(T0.fit)}</h2><p class="prompt">${esc(T0.noRolePrompt)}</p>
    <div class="fld"><label class="sr" for="fit-role">${esc(T0.targetRole)}</label>${roleSelect('fit-role')}<p class="help" id="fit-role-h">${esc(T0.targetHelp)}</p></div></section>`;
  const scopes = `<div class="scopes" role="group" aria-label="Scope">${['remote', 'italy', 'remote_italy_ok', 'global'].map(k => `<button data-act="scope" data-v="${k}" aria-pressed="${st.scope === k}">${esc(T0.scopeShort[k])}</button>`).join('')}</div>`;
  if (f.status !== 'ok') return `<section class="panel fitc"><h2 class="ph2">${esc(T0.fit)}</h2>${scopes}<div class="thin lg"><span class="slot"></span>${esc(T0.tooFew(f.n))}</div></section>`;
  const line = T0.fitLine(roleName(c.targetRoleId), T0.scopes[st.scope], nf().format(f.pool));
  const gapRow = r => `<li><span class="rk">${r.rank}</span><div><span class="c gap">${ic('x', 'i s')}${esc(skillName(r.skillId))}<span class="sr">, missing</span></span><div class="meta">${esc(T0.askedInRole(pct(r.asked), pct(r.required / r.asked)))}</div></div><button class="btn sm" data-act="addgap" data-skill="${r.skillId}" aria-label="${esc(T0.add)} ${esc(skillName(r.skillId))}">${ic('plus', 'i s')}${esc(T0.add)}</button></li>`;
  const gaps = mode === 'compact' ? f.gaps.slice(0, 6) : f.gaps.slice(0, 10);
  return `<section class="panel fitc" aria-labelledby="fit-h">
    <h2 id="fit-h" class="ph2">${esc(T0.fit)}</h2><p class="win">${esc(line)}</p>${scopes}
    <div class="fitfig"><div class="fig">${nf().format(Math.round(f.value * 100))}<small>%</small></div><div class="figsub">${esc(T0.fitCov(f.covered.length, 30))}</div></div>
    <h3 class="h3">${esc(T0.gapsH)}</h3><ol class="gapl">${gaps.map(gapRow).join('')}</ol>
    ${mode === 'full' ? `<h3 class="h3">${esc(T0.coveredH)}</h3><div class="tags">${f.covered.map(r => `<span class="c ok">${ic('check', 'i s')}${esc(skillName(r.skillId))}<span class="sr">, on your CV</span></span>`).join('')}</div>` : ''}
    <p class="def" style="margin-top:12px">${esc(T0.fitDef)} <a class="lnk" href="#" onclick="return false">${esc(T0.seeInsights)} ${ic('arrow', 'i s')}</a></p></section>`;
}
// ---------- templates: the `cv.template` set (round 3) ----------
const TEMPLATES = { letter: { en: 'Letter', it: 'Lettera' }, sidebar: { en: 'Sidebar', it: 'Colonna laterale' }, compact: { en: 'Compact', it: 'Compatto' } };
const tplOf = c => TEMPLATES[c.template] ? c.template : 'letter';
const optsOf = c => c.templateOptions || (c.templateOptions = { techLine: true, skillYears: false });
let STATIC = false; // true while rendering print-only pages (thumbnails, the PDF stand-in, "View sent CV")
// The page drawn in HTML (production: the same layout as an @react-pdf/renderer template, rendered in the browser).
function pdfPage(c) { const keep = st.override; st.override = c; STATIC = true; const h = paperHTML(c, 'none'); STATIC = false; st.override = keep; return h; }
const GROUPS = { lang: 'lang', fw: 'fw', tool: 'tool', practice: 'practice', cloud: 'cloud', db: 'cloud', domain: 'other', soft: 'other' };
function printOrder(c, spoken) {
  return c.skills.filter(s => (M.SKILL[s.skillId].cat === 'spoken') === spoken)
    .sort((a, b) => ((demandOf(c, b.skillId) || {}).demand || 0) - ((demandOf(c, a.skillId) || {}).demand || 0) || (b.years ?? -1) - (a.years ?? -1) || M.SKILL[a.skillId][c.language].localeCompare(M.SKILL[b.skillId][c.language]));
}
function skillsPrint(c, tpl) {
  const L = c.language, Pr = PRINT[L], o = optsOf(c), list = printOrder(c, false);
  const one = (s, sep = ' · ') => `${esc(M.SKILL[s.skillId][L])}${o.skillYears && s.years != null ? `<span class="yrs">${sep}${s.years} ${esc(Pr.y)}</span>` : ''}`;
  if (!list.length) return '';
  if (tpl === 'sidebar') return `<ul class="skcol">${list.map(s => `<li><span>${esc(M.SKILL[s.skillId][L])}</span>${o.skillYears && s.years != null ? `<i>${s.years} ${esc(Pr.y)}</i>` : ''}</li>`).join('')}</ul>`;
  if (tpl === 'compact') {
    const g = {}; list.forEach(s => { const k = GROUPS[M.SKILL[s.skillId].cat]; (g[k] = g[k] || []).push(s); });
    return ['lang', 'fw', 'tool', 'practice', 'cloud', 'other'].filter(k => g[k]).map(k => `<div class="skg"><b>${esc(Pr.groups[k])}:</b> ${g[k].map(s => one(s, ' ')).join(', ')}</div>`).join('');
  }
  return `<p class="skin">${list.map(s => one(s)).join('<span class="sep">, </span>')}</p>`;
}
function langsPrint(c, tpl) {
  const L = c.language, Pr = PRINT[L], list = printOrder(c, true);
  const lv = s => s.level ? (s.level === 'native' ? Pr.native : s.level) : '';
  if (tpl === 'sidebar') return `<ul class="skcol">${list.map(s => `<li><span>${esc(M.SKILL[s.skillId][L])}</span><i>${esc(lv(s))}</i></li>`).join('')}</ul>`;
  return `<p class="skin">${list.map(s => `${esc(M.SKILL[s.skillId][L])}${s.level ? ` (${esc(lv(s))})` : ''}`).join(', ')}</p>`;
}
function paperHTML(c, mode) {
  const T0 = t(), L = c.language, Pr = PRINT[L], tpl = tplOf(c), b = c.content.basics, ed = !STATIC;
  const secBlock = sec => !ed && !c.content[sec].length ? '' : `<section class="psec" aria-label="${esc(Pr[sec])}"><h4>${esc(Pr[sec])}</h4>${c.content[sec].map(e => paperEntry(sec, e, mode)).join('')}
    ${ed && c.content[sec].length < M.LIMITS[SECTIONS[sec].max] ? `<button class="padd" data-act="add" data-sec="${sec}">${ic('plus', 'i s')}${esc(T0[SECTIONS[sec].add])}</button>` : ''}</section>`;
  const selsk = ed && st.sel && st.sel.kind === 'skills' ? 'selsk' : '';
  const editSk = ed ? `<button class="pskedit" data-act="select" data-kind="skills">${ic('pen', 'i s')}${st.lang === 'it' ? 'Modifica competenze e lingue' : 'Edit skills and languages'}</button>` : '';
  const skills = `<section class="psec pskills ${selsk}" ${ed ? 'data-act="select" data-kind="skills"' : ''}><h4>${esc(Pr.skills)}</h4>${skillsPrint(c, tpl) || (ed ? `<p class="ph-empty">${esc(T0.addSkill)}</p>` : '')}${tpl === 'sidebar' ? '' : editSk}</section>`;
  const langs = printOrder(c, true).length || ed ? `<section class="psec pskills ${selsk}" ${ed ? 'data-act="select" data-kind="skills"' : ''}><h4>${esc(Pr.languages)}</h4>${langsPrint(c, tpl)}${tpl === 'sidebar' ? editSk : ''}</section>` : '';
  const contacts = (sep) => [pin('basics.email', T0.email, 'sm', false, 254), pin('basics.phone', T0.phone, 'sm', false, 40), pin('basics.location.city', T0.city, 'sm', false, 100), ...b.links.map(l => pin(`basics.links.${l.id}.url`, T0.url, 'sm', false, 500, l.label || T0.url))].join(sep);
  const name = pin('basics.fullName', T0.fullName, 'name', false, 100), head = pin('basics.headline', T0.headline, 'hl', PHONE.matches, 120);
  const summary = (ed || c.content.summary) ? `<section class="psec"><h4>${esc(Pr.summary)}</h4>${pin('summary', T0.secSummary, 'para', true, 1200)}</section>` : '';
  const footer = c.content.privacyConsent ? `<footer>${esc(Pr.privacy)}</footer>` : '';
  let body;
  if (tpl === 'sidebar') body = `<header>${name}${head}</header><div class="pgrid"><aside class="pside"><div class="pct col">${contacts('')}</div>${skills}${langs}${secBlock('certifications')}</aside><div class="pmain">${summary}${secBlock('experience')}${secBlock('projects')}${secBlock('education')}</div></div>${footer}`;
  else if (tpl === 'compact') body = `<header class="hc"><div>${name}${head}</div><div class="pct col">${contacts('')}</div></header>${skills}${langs}${summary}${secBlock('experience')}${secBlock('projects')}<div class="p2">${secBlock('education')}${secBlock('certifications')}</div>${footer}`;
  else body = `<header>${name}${head}<div class="pct">${contacts('<span class="dot">·</span>')}</div></header>${summary}${secBlock('experience')}${secBlock('projects')}${secBlock('education')}${secBlock('certifications')}${skills}${langs}${footer}`;
  return `<div class="paper t-${tpl} ${STATIC ? 'static' : ''}" lang="${L}">${STATIC ? '' : noticeBar(c, 'page')}${body}</div>`;
}

// ===================== shell =====================
function rail() {
  const T0 = t();
  const cur = ROUND === 4 ? st.page : 'cvs', key = { search: 'search', queue: 'applynext', chart: 'insights', file: 'cvs' };
  const n = (icon, label, _c, cnt) => `<a class="nv" href="#" data-act="nav" data-v="${key[icon]}" ${cur === key[icon] ? 'aria-current="page"' : ''} aria-label="${label}">${ic(icon)}<span class="lbl">${label}</span>${cnt ? `<span class="cnt">${cnt}</span>` : ''}</a>`;
  const off = (icon, label) => `<span class="nv" aria-disabled="true">${ic(icon)}<span class="lbl">${label}</span><span class="soon">${T0.soon}</span></span>`;
  return `<nav class="rail" aria-label="Main"><div class="logo">jobdash</div>${n('search', T0.search)}${n('queue', T0.applyNext, false, 5)}${off('mail', T0.applications)}${n('chart', T0.insights)}${n('file', T0.cvs, true)}
    <div class="rail-foot"><label for="cv-rail">${T0.activeCv}</label>${cvSelect('cv-rail')}<label>${T0.lang}</label>${langSeg()}</div></nav>`;
}
const cvSelect = id => {
  const S = NOCV.S[st.lang];
  if (!st.cvs.length) return `<select id="${id}" data-act="active" aria-label="${t().activeCv}"><option value="" selected disabled>${esc(S.railNone)}</option><option value="__new">${esc(S.railCreate)}</option></select>`;
  return `<select id="${id}" data-act="active" aria-label="${t().activeCv}">${st.activeId ? '' : `<option value="" selected disabled>${esc(S.railChoose)}</option>`}${st.cvs.map(c => `<option value="${c.id}" ${c.id === st.activeId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`;
};
const langSeg = () => `<span class="seg" role="group" aria-label="${t().lang}">${['en', 'it'].map(l => `<button data-act="lang" data-v="${l}" aria-pressed="${st.lang === l}">${l.toUpperCase()}</button>`).join('')}</span>`;
const topbar = () => `<header class="topbar"><span class="logo">jobdash</span>${cvSelect('cv-top')}${langSeg()}</header>`;
const tabbar = () => { const T0 = t(); return `<nav class="tabbar" aria-label="Main"><a href="#" onclick="return false">${ic('search')}${T0.search}</a><a href="#" onclick="return false">${ic('queue')}${T0.applyNext.split(' ')[0]}<span class="cnt">5</span></a><a href="#" onclick="return false" aria-current="page">${ic('file')}${T0.cvs}</a><button>${ic('more')}${T0.more}</button></nav>`; };
const langTag = l => `<span class="ltag" title="${l === 'it' ? t().italian : t().english}">${l.toUpperCase()}</span>`;
const activeTag = () => `<span class="atag">${ic('check', 'i s')}${esc(t().active)}</span>`;
function capNote(where) {
  if (st.capMsg !== where) return '';
  return `<p class="capmsg" role="status">${ic('info', 'i s')}${esc(st.role === 'guest' ? t().capGuest(cap()) : t().capMember(cap()))}</p>`;
}
const noticeAt = where => ROUND !== 5 ? where === 'head' : ({ K1: 'head', K2: 'plane', K3: 'page' }[st.variant] === where);
function noticeBar(c, where = 'head') {
  if (!noticeAt(where)) return '';
  const src = translateNotice(c); if (!src) return '';
  const T0 = t();
  return `<div class="notice n-${where}" role="note">${ic('languages', 'i')}<div><b>${esc(T0.translateNotice(src.name, c.language))}</b>
    <span class="later">${ic('sparkle', 'i s')}${st.lang === 'it' ? 'Traduci con l’AI' : 'Translate with AI'} · ${esc(T0.soon)}</span></div><button class="ib" data-act="dismiss" aria-label="${esc(T0.dismiss)}">${ic('x', 'i s')}</button></div>`;
}
const lineage = c => { const s = byId(c.clonedFrom); return s ? `<span class="meta">${esc(t().clonedFrom)} <a class="lnk" href="#" data-act="open" data-id="${s.id}">${esc(s.name)}</a></span>` : ''; };
function rowActions(c, compact) {
  const T0 = t();
  return `${c.id !== st.activeId ? `<button class="btn sm" data-act="makeactive" data-id="${c.id}">${esc(T0.makeActive)}</button>` : ''}
    <button class="btn sm" data-act="clone" data-id="${c.id}" ${c.needsRepair ? `disabled title="${st.lang === 'it' ? 'Si potrà duplicare dopo la riparazione' : 'You can duplicate it once it’s repaired'}"` : ''}>${ic('copy', 'i s')}${compact ? `<span class="sr">${esc(T0.duplicate)}</span>` : esc(T0.duplicate)}</button>
    <button class="btn sm" data-act="del" data-id="${c.id}" aria-label="${esc(T0.del)} ${esc(c.name)}">${ic('trash', 'i s')}</button>`;
}

// ===================== variant A · Sheets =====================
function listA() {
  const T0 = t();
  const rows = st.cvs.map(c => `<tr>
      <td><a class="rt" href="#" data-act="open" data-id="${c.id}">${esc(c.name)}</a>${c.id === st.activeId ? ' ' + activeTag() : ''}<div>${lineage(c)}</div></td>
      <td>${langTag(c.language)}</td><td>${c.targetRoleId ? esc(roleName(c.targetRoleId)) : `<span class="meta">${esc(T0.noRole)}</span>`}</td>
      <td class="meta nowrap">${esc(fmtEdited(c.updatedAt))}</td><td class="r nowrap">${rowActions(c, true)}</td></tr>`).join('');
  return `<div class="head"><h1>${esc(T0.cvsTitle)}</h1><span class="meta">${esc(T0.countOf(st.cvs.length, cap()))}</span>
      <span class="hacts"><button class="btn" data-act="new">${ic('plus', 'i s')}${esc(T0.newCv)}</button><span class="btn off" aria-disabled="true">${ic('upload', 'i s')}${esc(T0.importCv)}<span class="soon">${esc(T0.soon)}</span></span></span></div>
    ${capNote('new')}${capNote('clone')}
    <p class="scope">${esc(T0.listHint)}<span class="demo">${esc(T0.demo)}</span></p>
    <div class="sheet"><table class="cvt"><thead><tr><th>${esc(T0.colName)}</th><th>${esc(T0.colLang)}</th><th>${esc(T0.colRole)}</th><th>${esc(T0.colEdited)}</th><th class="r"><span class="sr">${esc(T0.colActions)}</span></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
function editorHead(c, actions = true) {
  const T0 = t();
  return `<div class="ebar"><a class="lnk back" href="#" data-act="list">${ic('back', 'i s')}${esc(T0.allCvs)}</a></div>
    <div class="head"><h1>${esc(c.name)}</h1>${langTag(c.language)}${c.id === st.activeId ? activeTag() : `<button class="btn sm" data-act="makeactive" data-id="${c.id}">${esc(T0.makeActive)}</button>`}${lineage(c)}
      ${actions ? `<span class="hacts">${saveStatus()}<button class="btn" data-act="clone" data-id="${c.id}">${ic('copy', 'i s')}${esc(T0.duplicate)}</button><button class="btn" data-act="preview">${ic('eye', 'i s')}${esc(T0.preview)}</button><button class="btn" data-act="export">${ic('download', 'i s')}${esc(T0.exportPdf)}</button></span>` : ''}</div>
    ${capNote('clone')}${noticeBar(c)}`;
}
function editorA() {
  const c = cv(), T0 = t(), ws = completeness(c);
  const secs = [['basics', T0.secBasics, basicsFields()], ['summary', T0.secSummary, summaryField()], ['experience', T0.secExperience, entryList('experience')], ['skills', T0.secSkills, skillsBlock()],
    ['projects', T0.secProjects, entryList('projects')], ['education', T0.secEducation, entryList('education')], ['certifications', T0.secCerts, entryList('certifications')], ['settings', T0.secSettings, settingsFields()]];
  const idx = secs.map(([k, l]) => { const n = ws.filter(w => w.sec === k).length; return `<a href="#sec-${k}" class="ix">${esc(l)}${n ? `<span class="wn">${ic('alert', 'i s')}${n}</span>` : ''}</a>`; }).join('');
  return `${editorHead(c)}
    <div class="a-grid"><nav class="a-ix" aria-label="${esc(T0.onThisPage)}"><div class="flbl">${esc(T0.onThisPage)}</div>${idx}${ws.length ? `<p class="meta" style="margin-top:10px">${esc(T0.warnings(ws.length))}</p>` : ''}</nav>
      <div class="a-main">${secs.map(([k, l, body]) => `<section class="panel sec" id="sec-${k}" aria-labelledby="h-${k}"><h2 class="ph2" id="h-${k}">${esc(l)}</h2>${body}</section>`).join('')}</div>
      <aside class="a-side">${fitCard('compact')}</aside></div>
    ${st.previewOpen ? `<div class="scrim on" data-act="closepreview"></div><aside class="pplane" aria-label="${esc(T0.preview)}"><div class="pph"><b>${esc(T0.preview)}</b><span class="meta">${esc(c.template)} · ${c.language.toUpperCase()}</span><button class="btn sm" data-act="export">${ic('download', 'i s')}${esc(T0.exportPdf)}</button><button class="ib" data-act="closepreview" aria-label="Close">${ic('x', 'i s')}</button></div><div class="pscroll">${pdfPage(c)}</div></aside>` : ''}`;
}

// ===================== variant B · Paper =====================
function listB() {
  const T0 = t();
  return `<div class="head"><h1>${esc(T0.cvsTitle)}</h1><span class="meta">${esc(T0.countOf(st.cvs.length, cap()))}</span>
      <span class="hacts"><button class="btn" data-act="new">${ic('plus', 'i s')}${esc(T0.newCv)}</button><span class="btn off" aria-disabled="true">${ic('upload', 'i s')}${esc(T0.importCv)}<span class="soon">${esc(T0.soon)}</span></span></span></div>
    ${capNote('new')}${capNote('clone')}<p class="scope">${esc(T0.listHint)}<span class="demo">${esc(T0.demo)}</span></p>
    <ul class="ledger">${[...st.cvs].sort((a, b) => (b.id === st.activeId) - (a.id === st.activeId) || String(b.updatedAt).localeCompare(String(a.updatedAt))).map(c => {
      const f = fitFor(c, st.scope);
      return `<li class="lrow ${c.id === st.activeId ? 'act' : ''}"><a class="thumb" href="#" data-act="open" data-id="${c.id}" aria-hidden="true" tabindex="-1"><div class="thumbin">${c.needsRepair ? `<div class="rthumb">${ic('alert', 'i')}<b>${st.lang === 'it' ? 'Da riparare' : 'Needs repair'}</b></div>` : pdfPage(c)}</div></a>
        <div class="lmain"><div class="lt"><a class="rt" href="#" data-act="open" data-id="${c.id}">${esc(c.name)}</a>${langTag(c.language)}${c.needsRepair ? `<span class="rtag">${ic('alert', 'i s')}${st.lang === 'it' ? 'Da riparare' : 'Needs repair'}</span>` : ''}${c.id === st.activeId ? activeTag() : ''}</div>
          <div class="meta">${c.targetRoleId ? esc(roleName(c.targetRoleId)) : esc(T0.noRole)} · ${esc(T0.colEdited)} ${esc(fmtEdited(c.updatedAt))}</div><div>${lineage(c)}</div>
          ${f.status === 'ok' ? `<div class="lfit"><span class="figs">${nf().format(Math.round(f.value * 100))}%</span> <span class="meta">${esc(T0.fit.toLowerCase())} · ${esc(T0.scopeShort[st.scope])}</span></div>` : ''}</div>
        <div class="lacts">${rowActions(c)}</div></li>`;
    }).join('')}</ul>`;
}
// Paper inputs: borderless until hover/focus, sized to their content.
function pin(path, ph, cls = '', area = false, max, label) {
  const c = cv(), v = getPath(c, path) ?? '', id = fid(path), w = warnFor(c, path);
  if (STATIC) return v ? `<span class="pt ${cls}">${esc(v)}</span>` : '';
  const a = `id="${id}" data-path="${path}" data-label="${esc(label || ph)}" placeholder="${esc(ph)}" aria-label="${esc(label || ph)}" ${max ? `maxlength="${max}"` : ''} ${w ? `data-warn="${esc(w.msg)}"` : ''}`;
  return area ? `<textarea class="pi ${cls} ${w ? 'w' : ''}" ${a} rows="1">${esc(v)}</textarea>` : `<input class="pi ${cls} ${w ? 'w' : ''}" ${a} value="${esc(v)}" autocomplete="off">`;
}
const isSel = id => !!(st.sel && st.sel.id === id);
const MAIN = { experience: [['role', 'role'], ['organisation', 'organisation']], education: [['qualification', 'qualification'], ['institution', 'institution']], projects: [['name', 'projectName'], ['role', 'projectRole']], certifications: [['name', 'certName'], ['issuer', 'issuer']] };
function entryControls(sec, e) {
  const T0 = t(), list = cv().content[sec], i = list.findIndex(x => x.id === e.id), title = esc(entryTitle(sec, e));
  return `<span class="ectl" data-entry="${e.id}" data-sec="${sec}"><button class="arr" data-act="move" data-sec="${sec}" data-id="${e.id}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="${esc(T0.moveUp)}: ${title}">${ic('up', 'i s')}</button><button class="arr" data-act="move" data-sec="${sec}" data-id="${e.id}" data-d="1" ${i === list.length - 1 ? 'disabled' : ''} aria-label="${esc(T0.moveDown)}: ${title}">${ic('down', 'i s')}</button>
    <button class="btn sm" data-act="rm" data-sec="${sec}" data-id="${e.id}">${ic('trash', 'i s')}${esc(T0.remove)}</button>${list.length > 1 && sec !== 'certifications' ? `<button class="btn sm ghost" data-act="sortdate" data-sec="${sec}">${ic('sort', 'i s')}${esc(T0.sortByDate)}</button>` : ''}</span>`;
}
// What doesn't sit on the page as typed text: dates, "ongoing", links, tags.
function entryMeta(sec, e) {
  const T0 = t(), L = cv().language;
  const dates = sec === 'certifications' ? field({ path: `certifications.${e.id}.issued`, label: T0.issued, cls: 'date', ph: st.lang === 'it' ? 'es. 2021-09' : 'e.g. 2021-09' })
    : `<div class="g2">${dateField(sec, e, 'start', T0.start)}${e.end != null ? dateField(sec, e, 'end', T0.end) : `<div class="fld"><div class="fl"><span class="flbl">${esc(T0.end)}</span></div><div class="present">${esc(PRINT[L].present)}</div></div>`}</div>${sec !== 'education' ? ongoingBox(sec, e) : ''}`;
  const url = sec === 'projects' ? field({ path: `projects.${e.id}.url`, label: T0.projectUrl, max: 500, type: 'url' }) : sec === 'certifications' ? field({ path: `certifications.${e.id}.url`, label: T0.url, max: 500, type: 'url' }) : '';
  return dates + url + (sec === 'experience' || sec === 'projects' ? tagEditor(sec, e) : '');
}
function paperEntry(sec, e, mode) {
  const c = cv(), L = c.language, T0 = t(), sel = isSel(e.id), m = MAIN[sec];
  const dates = sec === 'certifications' ? (fmtYM(e.issued, L) || (sel ? T0.issued : '')) : fmtRange(e.start, e.end, L, sec !== 'education');
  const descKey = sec === 'education' ? 'notes' : 'description';
  const tech = optsOf(c).techLine && e.skillIds && e.skillIds.length;
  return `<div class="pent ${sel ? 'sel' : ''}" data-entry="${e.id}" data-sec="${sec}" ${STATIC ? '' : 'data-act="select" data-kind="entry"'}>
    <div class="peh">${pin(`${sec}.${e.id}.${m[0][0]}`, T0[m[0][1]], 'b', false, 120)}${e[m[1][0]] || !STATIC ? '<span class="pdash">·</span>' : ''}${pin(`${sec}.${e.id}.${m[1][0]}`, T0[m[1][1]], '', false, 120)}
      ${STATIC ? `<span class="pdates">${esc(dates)}</span>` : `<button class="pdates" data-act="select" data-kind="entry" data-focusdate="1" data-focus-entry aria-label="${esc(T0.start)} / ${esc(T0.end)}: ${esc(dates)}">${esc(dates) || '&nbsp;'}</button>`}</div>
    ${sec === 'experience' && (e.location || sel) ? `<div class="ploc">${pin(`experience.${e.id}.location`, T0.location, 'sm', false, 100)}</div>` : ''}
    ${sec !== 'certifications' && (e[descKey] || sel) ? pin(`${sec}.${e.id}.${descKey}`, T0[descKey === 'notes' ? 'notes' : 'description'], 'desc', true, 1500) : ''}
    ${e.highlights && (e.highlights.length || !STATIC) ? `<ul class="phl2">${e.highlights.map((h, k) => `<li>${pin(`${sec}.${e.id}.highlights.${k}`, T0.highlights, '', true, 300, `${T0.highlights} ${k + 1}`)}</li>`).join('')}${sel && e.highlights.length < 8 ? `<li class="addhl"><button class="lnk" data-act="addhl" data-sec="${sec}" data-id="${e.id}">${ic('plus', 'i s')}${esc(T0.addHighlight)}</button></li>` : ''}</ul>` : ''}
    ${tech ? `<div class="ptech"><b>${esc(PRINT[L].tech)}:</b> ${e.skillIds.map(id => esc(M.SKILL[id][L])).join(', ')}</div>` : ''}
    ${mode === 'tray' && sel ? `<div class="tray" role="group" aria-label="${esc(entryTitle(sec, e))}"><div class="trayh">${entryControls(sec, e)}<span class="np">${st.lang === 'it' ? 'Non stampato così: date e competenze finiscono nella pagina come sopra.' : 'Not printed as shown: dates and skills reach the page as above.'}</span>${ROUND >= 5 ? `<span class="later">${ic('sparkle', 'i s')}${st.lang === 'it' ? 'Migliora questa voce con l’AI' : 'Improve this entry with AI'} · ${esc(t().soon)}</span>` : ''}</div>${entryMeta(sec, e)}</div>` : ''}
  </div>`;
}
// Skills for a 400px plane: one item per skill, years and demand on the second line.
function skillListNarrow() {
  const c = cv(), T0 = t();
  const sorted = spoken => c.skills.filter(s => (M.SKILL[s.skillId].cat === 'spoken') === spoken)
    .sort((a, b) => ((demandOf(c, b.skillId) || {}).demand || 0) - ((demandOf(c, a.skillId) || {}).demand || 0) || skillName(a.skillId).localeCompare(skillName(b.skillId)));
  const hard = sorted(false).map(s => {
    const u = usedIn(c, s.skillId), sg = suggestYears(c, s.skillId), sk = M.SKILL[s.skillId];
    return `<li><div class="sk1"><span class="c ok">${ic('check', 'i s')}${esc(skillName(s.skillId))}</span>${sk.retired ? `<span class="ret" title="${esc(T0.retiredHelp)}">${esc(T0.retired)}</span>` : ''}<span class="sk-d">${demandCell(c, s.skillId)}</span>
        <button class="ib" data-act="rmskill" data-skill="${s.skillId}" aria-label="${esc(T0.removeSkill(skillName(s.skillId)))}. ${esc(T0.removeSkillNote(u.roles + u.projects))}">${ic('x', 'i s')}</button></div>
      <div class="sk2"><span class="yin"><input type="number" min="0" max="40" inputmode="numeric" data-act="years" data-skill="${s.skillId}" value="${s.years ?? ''}" aria-label="${esc(T0.yearsAria(skillName(s.skillId)))}"><span class="meta">${esc(T0.y)}</span></span>
        ${sg && s.years == null ? `<button class="sug" data-act="suggest" data-skill="${s.skillId}" data-v="${sg.years}">${esc(T0.suggest(sg.years, sg.roles))}</button>` : ''}
        ${sg && s.years != null && sg.years !== s.years ? `<span class="yhint">${esc(st.lang === 'it' ? `Le tue date dicono ${sg.years} anni` : `Your dates say ${sg.years} y`)}</span>` : ''}
        <span class="meta">${u.roles || u.projects ? `${esc(T0.usedPrefix)} ${esc(T0.usedIn(u.roles, u.projects))}` : esc(T0.notTagged)}</span></div></li>`;
  }).join('');
  const langs = sorted(true).map(s => `<li><div class="sk1"><b>${esc(skillName(s.skillId))}</b><select data-act="level" data-skill="${s.skillId}" aria-label="${esc(T0.level)}: ${esc(skillName(s.skillId))}"><option value="">${esc(T0.level)}</option>${['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'native'].map(l => `<option value="${l}" ${s.level === l ? 'selected' : ''}>${l === 'native' ? esc(T0.native) : l}</option>`).join('')}</select><span class="sk-d">${demandCell(c, s.skillId)}</span>
      <button class="ib" data-act="rmskill" data-skill="${s.skillId}" aria-label="${esc(T0.removeSkill(skillName(s.skillId)))}">${ic('x', 'i s')}</button></div></li>`).join('');
  return `<div class="skhead">${picker('cv', T0.addSkill)}</div>
    <div class="skmeta"><span class="meta">${esc(T0.skillCount(c.skills.length, M.LIMITS.cvSkills))}</span><span class="later">${ic('sparkle', 'i s')}${st.lang === 'it' ? 'Suggerisci competenze dalla mia esperienza' : 'Suggest skills from my experience'} · ${esc(T0.soon)}</span></div>
    ${c.targetRoleId ? `<p class="meta" style="margin:8px 0 4px">${esc(T0.demandFor(roleName(c.targetRoleId)))} · ${esc(T0.scopeShort[st.scope])}</p>` : ''}
    <h3 class="h3">${esc(T0.skillsH)}</h3><ul class="skl">${hard}</ul><h3 class="h3">${esc(T0.languagesH)}</h3><ul class="skl">${langs}</ul>`;
}
function saveStatus() {
  const T0 = t(), s = st.saveState || 'saved';
  const inner = s === 'saving' ? esc(T0.saving) : s === 'failed' ? `${ic('alert', 'i s')}${st.lang === 'it' ? 'Non salvato, nuovo tentativo…' : 'Not saved, retrying…'}` : `${ic('check', 'i s')}${esc(T0.savedAt(st.savedAt))}`;
  return `<span class="save ${s}" id="save" aria-live="polite">${inner}</span>`;
}
function editorB(mode = 'insp') {
  const c = cv(), T0 = t(), L = c.language, Pr = PRINT[L], ws = completeness(c);
  const skillsSel = st.sel && st.sel.kind === 'skills';
  const paper = paperHTML(c, mode);
  const selEntry = () => { if (!st.sel || st.sel.kind !== 'entry') return null; const list = c.content[st.sel.section]; const i = list.findIndex(e => e.id === st.sel.id); return i < 0 ? null : { sec: st.sel.section, e: list[i], i, n: list.length }; };
  const entryPanel = se => `<h2 class="dt">${esc(entryTitle(se.sec, se.e))}</h2><p class="meta">${esc(T0[SECTIONS[se.sec].title])} · ${se.i + 1} / ${se.n}</p><div class="irow">${entryControls(se.sec, se.e)}</div>${entryMeta(se.sec, se.e)}`;
  const settings = () => `<h2 class="dt">${esc(T0.secSettings)}</h2>${settingsFields()}`;
  let plane;
  if (mode === 'insp') {
    const se = selEntry();
    plane = se ? `<div class="iph"><button class="lnk" data-act="deselect">${ic('back', 'i s')}${st.lang === 'it' ? 'Torna al CV' : 'Back to the CV'}</button></div>${entryPanel(se)}`
      : skillsSel ? `<div class="iph"><button class="lnk" data-act="deselect">${ic('back', 'i s')}${st.lang === 'it' ? 'Torna al CV' : 'Back to the CV'}</button></div><h2 class="dt">${esc(T0.secSkills)}</h2>${skillListNarrow()}`
      : `${settings()}<div style="margin-top:18px">${fitCard('compact')}</div>`;
  } else if (mode === 'tray') {
    plane = `${noticeBar(c, 'plane')}<details class="setd" ${st.setOpen ? 'open' : ''}><summary>${esc(T0.secSettings)} <span class="meta">${c.targetRoleId ? esc(roleName(c.targetRoleId)) : esc(T0.noRole)} · ${L.toUpperCase()} · ${esc(TEMPLATES[tplOf(c)][st.lang])}</span></summary>${settingsFields()}</details>
      ${fitCard('compact')}<section class="plsec" aria-labelledby="sk-h"><h2 class="ph2" id="sk-h">${esc(T0.secSkills)}</h2>${skillListNarrow()}</section>`;
  } else {
    const se = selEntry(), tab = st.ptab || (se ? 'entry' : 'fit');
    const tabs = [['entry', st.lang === 'it' ? 'Voce' : 'Entry'], ['skills', st.lang === 'it' ? 'Competenze' : 'Skills'], ['fit', T0.marketFitTab], ['settings', st.lang === 'it' ? 'Impostazioni' : 'Settings']];
    const body = tab === 'entry' ? (se ? entryPanel(se) : `<p class="empty-tab">${st.lang === 'it' ? 'Seleziona una voce sulla pagina per modificarne date, competenze e ordine.' : 'Select an entry on the page to edit its dates, skills and order.'}</p>`)
      : tab === 'skills' ? skillListNarrow() : tab === 'fit' ? fitCard('full') : settingsFields();
    plane = `<div class="tabs ptabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" id="ptab-${k}" aria-selected="${tab === k}" aria-controls="ptp" data-act="ptab" data-v="${k}" tabindex="${tab === k ? 0 : -1}">${esc(l)}${k === 'skills' ? `<span class="tn">${c.skills.length}</span>` : ''}</button>`).join('')}</div><div id="ptp" role="tabpanel" aria-labelledby="ptab-${tab}" class="ptp">${body}</div>`;
  }
  const warnBtn = ws.length ? `<button class="btn sm ghost wbtn" data-act="nextwarn">${ic('alert', 'i s')}${esc(T0.warnings(ws.length))}</button>` : '';
  return { main: `${editorHead(c, false)}
    <div class="desk"><div class="deskcol"><div class="b-bar">${saveStatus()}${warnBtn}<span class="fstat" id="fstat" aria-live="polite"></span><span class="hacts"><button class="btn dbtn" data-act="details" aria-controls="cvdet" aria-expanded="${!!st.detailsOpen}">${ic('more', 'i s')}${st.lang === 'it' ? 'Dettagli' : 'CV details'}</button><button class="btn" data-act="clone" data-id="${c.id}">${ic('copy', 'i s')}<span class="bl">${esc(T0.duplicate)}</span></button><button class="btn" data-act="export" ${st.busy ? 'disabled aria-busy="true"' : ''}>${st.busy ? `<span class="spin" aria-hidden="true"></span>${esc(X().prep)}` : `${ic('download', 'i s')}${esc(T0.exportPdf)}`}</button></span></div>${paper}</div></div>`,
    plane: `${exportPlane(c)}<aside class="detail insp m-${mode} ${st.detailsOpen ? 'open' : ''}" id="cvdet" aria-label="${st.lang === 'it' ? 'Dettagli del CV' : 'CV details'}"><div class="dhead"><b>${st.lang === 'it' ? 'Dettagli del CV' : 'CV details'}</b><button class="ib dclose" data-act="details" aria-label="${esc(X().close)}">${ic('x', 'i s')}</button></div>${plane}</aside>${st.detailsOpen ? '<div class="scrim on dsc" data-act="details"></div>' : ''}` };
}

// ===================== variant C · Split =====================
function editorC() {
  const c = cv(), T0 = t(), ws = completeness(c);
  const tabs = [['basics', T0.secBasics, null], ['summary', T0.secSummary, null], ['experience', T0.secExperience, c.content.experience.length], ['skills', T0.secSkills, c.skills.length],
    ['projects', T0.secProjects, c.content.projects.length], ['education', T0.secEducation, c.content.education.length], ['certifications', T0.secCerts, c.content.certifications.length], ['settings', T0.secSettings, null]];
  const body = { basics: basicsFields, summary: summaryField, experience: () => entryList('experience'), skills: skillsBlock, projects: () => entryList('projects'), education: () => entryList('education'), certifications: () => entryList('certifications'), settings: settingsFields }[st.tab]();
  const master = `<nav class="c-master" aria-label="${esc(T0.cvsTitle)}"><div class="cmh"><b>${esc(T0.cvsTitle)}</b><span class="meta">${esc(T0.countOf(st.cvs.length, cap()))}</span></div>
    <button class="btn sm" data-act="new" style="width:100%;justify-content:center">${ic('plus', 'i s')}${esc(T0.newCv)}</button>${capNote('new')}
    <ul>${st.cvs.map(x => `<li><a href="#" data-act="open" data-id="${x.id}" ${x.id === c.id ? 'aria-current="true"' : ''}><span class="cmn">${esc(x.name)}</span><span class="cmm">${langTag(x.language)}${x.id === st.activeId ? activeTag() : ''}</span><span class="meta">${x.targetRoleId ? esc(roleName(x.targetRoleId)) : esc(T0.noRole)}</span></a></li>`).join('')}</ul>
    <span class="btn off sm" aria-disabled="true" style="width:100%">${ic('upload', 'i s')}${esc(T0.importCv)}<span class="soon">${esc(T0.soon)}</span></span></nav>`;
  return `<div class="c-grid">${master}
    <div class="c-form">
      <div class="head"><h1>${esc(c.name)}</h1>${langTag(c.language)}${c.id === st.activeId ? activeTag() : `<button class="btn sm" data-act="makeactive" data-id="${c.id}">${esc(T0.makeActive)}</button>`}<span class="hacts">${saveStatus()}<button class="btn sm" data-act="clone" data-id="${c.id}">${ic('copy', 'i s')}${esc(T0.duplicate)}</button><button class="btn sm" data-act="del" data-id="${c.id}" aria-label="${esc(T0.del)}">${ic('trash', 'i s')}</button></span></div>
      <div>${lineage(c)}</div>${capNote('clone')}${noticeBar(c)}
      <div class="tabs" role="tablist">${tabs.map(([k, l, n]) => { const w = ws.filter(x => x.sec === k).length; return `<button role="tab" id="tab-${k}" aria-selected="${st.tab === k}" aria-controls="tp" data-act="tab" data-v="${k}" tabindex="${st.tab === k ? 0 : -1}">${esc(l)}${n != null ? `<span class="tn">${n}</span>` : ''}${w ? `<span class="wn">${ic('alert', 'i s')}${w}</span>` : ''}</button>`; }).join('')}</div>
      <div class="panel tp" id="tp" role="tabpanel" aria-labelledby="tab-${st.tab}">${body}</div></div>
    <div class="c-prev"><div class="cph"><span class="vt" role="group" aria-label="Right pane"><button data-act="pane" data-v="preview" aria-pressed="${st.pane === 'preview'}">${esc(T0.livePreview)}</button><button data-act="pane" data-v="fit" aria-pressed="${st.pane === 'fit'}">${esc(T0.marketFitTab)}</button></span>
      ${st.pane === 'preview' ? `<span class="meta">${esc(c.template)} · ${c.language.toUpperCase()}</span><button class="btn sm" data-act="export" style="margin-left:auto">${ic('download', 'i s')}${esc(T0.exportPdf)}</button>` : ''}</div>
      <div id="cprev" class="${st.pane === 'preview' ? 'pscroll' : ''}">${st.pane === 'preview' ? pdfPage(c) : fitCard('full')}</div></div></div>`;
}

// ===================== round 4 · no CV =====================
const N = () => NOCV.S[st.lang];
// Importance only: required = solid 1px ink outline, the rest dashed. No ✓/✗, no vermilion (DESIGN.md "No-CV states").
const chipImp = (name, imp) => `<span class="c imp ${imp === 'req' ? 'req' : 'oth'}">${esc(name)}<span class="sr">, ${esc(imp === 'req' ? N().legendReq : N().legendOther).toLowerCase()}</span></span>`;
const noActiveLine = () => st.cvs.length && !st.activeId ? `<p class="capmsg" role="status">${ic('info', 'i s')}${esc(N().noActive)} <a class="lnk" href="#" data-act="gocvs">${esc(t().cvs)}</a></p>` : '';
function searchNoCv() {
  const S = N(), sel = NOCV.JOBS.find(j => j.id === (st.job || 1));
  const rows = NOCV.JOBS.map(j => `<tr aria-selected="${j.id === sel.id}" data-act="job" data-v="${j.id}" tabindex="${j.id === sel.id ? 0 : -1}">
    <td class="c-title"><b>${esc(j.title)}</b>${j.isNew ? ` <span class="newtag">${esc(S.newTag)}</span>` : ''}<div class="meta">${esc(j.company)} · ${esc(j.where)}</div><div class="chips">${j.skills.map(([n, i]) => chipImp(n, i)).join('')}</div></td>
    <td class="meta nowrap">${esc(j.salary)}</td><td class="r"><span class="dash" title="${esc(S.noMatchTip)}">—<span class="sr">${esc(S.noMatchTip)}</span></span></td><td class="meta nowrap">${esc(j.posted)}</td></tr>`).join('');
  const main = `<div class="head"><h1>${esc(S.search)}</h1></div>${noActiveLine()}
    <div class="tools"><label class="sbox">${ic('search', 'i s')}<input placeholder="${esc(S.searchPh)}" aria-label="${esc(S.search)}"></label>${['remote', 'italy'].map(k => `<button class="tg" aria-pressed="true"><span class="bx">${ic('check', 'i s')}</span>${esc(S[k])}</button>`).join('')}</div>
    <p class="scope">${esc(S.scope)}${st.role === 'guest' ? `<span class="demo">${esc(S.demo)}</span>` : ''}</p>
    <div class="legend"><span>${chipImp('React', 'req')} ${esc(S.legendReq)}</span><span>${chipImp('Storybook', 'pref')} ${esc(S.legendOther)}</span><span>${esc(S.legendNote)}</span></div>
    <table class="tbl"><thead><tr><th><button>${esc(S.colTitle)}</button></th><th><button>${esc(S.colSalary)}</button></th><th class="r"><button disabled title="${esc(S.matchDisabled)}">${esc(S.colMatch)}<span class="sr">. ${esc(S.matchDisabled)}</span></button></th><th aria-sort="descending"><button>${esc(S.colPosted)} ${ic('down', 'i s')}</button></th></tr></thead><tbody>${rows}</tbody></table>`;
  const req = sel.skills.filter(x => x[1] === 'req'), oth = sel.skills.filter(x => x[1] !== 'req');
  const plane = `<aside class="detail jdet" aria-label="${esc(sel.title)}"><h2 class="jt">${esc(sel.title)}</h2><div class="meta">${esc(sel.company)} · ${esc(sel.where)}</div><div class="meta">${esc(sel.salary)} · ${esc(sel.posted)}</div>
    <p class="nomatch"><a class="lnk" href="#" data-act="gocvs">${esc(st.cvs.length ? S.railChoose : S.addCvMatch)} ${ic('arrow', 'i s')}</a></p>
    <div class="jbtns"><button class="btn next">${esc(S.save)}</button><button class="btn">${esc(S.open)}</button></div>
    <h3 class="h3">${esc(S.req)} · ${req.length}</h3><div class="chips">${req.map(([n, i]) => chipImp(n, i)).join('')}</div>
    <h3 class="h3">${esc(S.pref)} · ${oth.length}</h3><div class="chips">${oth.map(([n, i]) => chipImp(n, i)).join('')}</div></aside>`;
  return { main, plane };
}
function applyNextNoCv() {
  const S = N();
  return { main: `<div class="head"><h1>${esc(S.applyNext)}</h1><span class="hacts"><button class="btn" disabled aria-describedby="rsw">${esc(S.resort)}</button></span></div>${noActiveLine()}
    <p class="meta" id="rsw" style="margin:-4px 0 14px;text-align:right">${esc(S.resortWhy)}</p>
    <ol class="qlist">${NOCV.JOBS.slice(0, 5).map((j, i) => `<li class="qi ${i === 0 ? 'head' : ''}"><span class="n">${i + 1}</span><div><b>${esc(j.title)}</b>${i === 0 ? ' <span class="nexttag">next</span>' : ''}<div class="meta">${esc(j.company)} · ${esc(j.where)} · ${esc(S.saved)} 2${i} Dec</div></div>
      <span class="dash" title="${esc(S.noMatchTip)}">—<span class="sr">${esc(S.noMatchTip)}</span></span><span class="ord"><button ${i === 0 ? 'disabled' : ''} aria-label="${esc(t().moveUp)}">${ic('up', 'i s')}</button><button ${i === 4 ? 'disabled' : ''} aria-label="${esc(t().moveDown)}">${ic('down', 'i s')}</button></span></li>`).join('')}</ol>` };
}
function insightsNoCv() {
  const S = N(), max = NOCV.TOP[0][1];
  return { main: `<div class="head"><h1>${esc(S.insights)}</h1></div>${noActiveLine()}
    <div class="tools"><label class="role">${esc(S.role)}<select><option>${esc(S.allRoles)}</option>${M.ROLES.map(r => `<option>${esc(r[st.lang])}</option>`).join('')}</select></label>${['remote', 'italy'].map(k => `<button class="tg" aria-pressed="true"><span class="bx">${ic('check', 'i s')}</span>${esc(S[k])}</button>`).join('')}</div>
    <p class="scope">${esc(S.scope)} · ${st.lang === 'it' ? 'aggiornato al 23 dic 2026' : 'as of 23 Dec 2026'}${st.role === 'guest' ? `<span class="demo">${esc(S.demo)}</span>` : ''}</p>
    <p class="lede">${S.lede(st.lang === 'it' ? '2318' : '2,318')}</p>
    <p class="meta" style="margin:0 0 16px">${ic('info', 'i s')} ${esc(S.addCvRole)} · <a class="lnk" href="#" data-act="gocvs">${esc(t().cvs)}</a></p>
    <section class="panel"><h2 class="ph2">${esc(S.skillsH)}</h2><table class="skt"><thead><tr><th>${esc(S.rank)}</th><th>${esc(S.skill)}</th><th>${esc(S.askedIn)}</th></tr></thead><tbody>
      ${NOCV.TOP.map(([n, v], i) => `<tr><td class="meta">${i + 1}</td><td><b>${esc(n)}</b></td><td><span class="dm"><svg class="mbar" style="width:220px" viewBox="0 0 220 10" aria-hidden="true"><rect width="${v / max * 220}" height="10" rx="2" class="m-req"/></svg><b>${v}%</b></span></td></tr>`).join('')}</tbody></table></section>` };
}
function newCvFields(pf) {
  const T0 = t();
  return `<div class="fld"><div class="fl"><label for="${pf}-name">${esc(T0.cvName)}</label></div><input id="${pf}-name" maxlength="80" placeholder="${esc(st.lang === 'it' ? 'es. Frontend · IT' : 'e.g. Frontend · EN')}"><p class="help">${esc(T0.cvNameHelp)} ${st.lang === 'it' ? 'Se lo lasci vuoto, usiamo ruolo e lingua.' : 'Leave it empty to use the role and language.'}</p></div>
    <fieldset class="fld rad"><legend class="flbl">${esc(T0.cvLang)}</legend>${['en', 'it'].map(l => `<label class="chk"><input type="radio" name="${pf}-lang" value="${l}" ${st.lang === l ? 'checked' : ''}><span>${esc(l === 'en' ? T0.english : T0.italian)}</span></label>`).join('')}<p class="help">${st.lang === 'it' ? 'La lingua in cui scrivi il CV: titoli, date e nomi delle competenze la seguono.' : 'The language you write the CV in: headings, dates and skill names follow it.'}</p></fieldset>
    <div class="fld"><div class="fl"><label for="${pf}-role">${esc(T0.targetRole)}</label></div><select id="${pf}-role"><option value="">${esc(T0.noRolePick)}</option>${M.ROLES.map(r => `<option value="${r.id}">${esc(r[st.lang])}</option>`).join('')}</select><p class="help">${esc(T0.targetHelp)}</p></div>`;
}
function cvsEmpty() {
  const T0 = t(), S = N();
  const head = `<div class="head"><h1>${esc(T0.cvsTitle)}</h1><span class="meta">${esc(T0.countOf(0, cap()))}</span></div>`;
  const perks = `<p class="flbl" style="margin:16px 0 6px">${esc(S.turnsOn)}</p><ul class="perks">${S.perks.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const importBtn = `<span class="btn off" aria-disabled="true">${ic('upload', 'i s')}${esc(T0.importCv)}<span class="soon">${esc(T0.soon)}</span></span>`;
  if (st.variant === 'N2') return `${head}<div class="blank-wrap"><div class="blankpage"><h2>${esc(S.start)}</h2>${newCvFields('bp')}<div class="dacts" style="justify-content:flex-start"><button class="btn ink" data-act="donew" data-p="bp">${ic('plus', 'i s')}${esc(S.create)}</button>${importBtn}</div></div>
    <div class="blank-side"><h2 class="ph2">${esc(S.emptyH)}</h2><p class="meta" style="font-size:14px">${esc(S.emptyP)}</p>${perks}</div></div>`;
  return `${head}<section class="panel emptyc"><h2>${esc(S.emptyH)}</h2><p>${esc(S.emptyP)}</p>${perks}<div class="dacts" style="justify-content:flex-start;margin-top:18px"><button class="btn ink" data-act="new">${ic('plus', 'i s')}${esc(T0.newCv)}</button>${importBtn}</div></section>`;
}

// ===================== round 6 · export =====================
// Paper is a close HTML approximation; the PDF comes from @react-pdf/renderer in the browser (ADR 0005), never stored.
// Fonts are registered on first export ("Preparing PDF…"); the completeness check asks once per CV, then never again.
const fileName = c => { const n = (c.content.basics.fullName || c.name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, ''); return `${n}-CV-${c.language.toUpperCase()}.pdf`; };
const X = () => st.lang === 'it' ? {
  prep: 'Preparazione del PDF…', prepWhy: 'La prima volta carichiamo i caratteri. Poi è immediato.', exact: 'Questo è il PDF esatto. La pagina dell’editor è un’approssimazione molto vicina.', pages: n => n === 1 ? '1 pagina' : `${n} pagine`,
  check: n => n === 1 ? 'Prima di inviarlo: 1 cosa da controllare' : `Prima di inviarlo: ${n} cose da controllare`, once: 'Te lo chiediamo solo una volta per questo CV.', anyway: 'Esporta comunque', fix: 'Correggi', dl: 'Scarica il PDF', file: 'Nome del file', done: f => `Scaricato “${f}”.`, title: 'Esporta il PDF', close: 'Chiudi', privacyOn: 'Con l’autorizzazione al trattamento dei dati', privacyOff: 'Senza l’autorizzazione al trattamento dei dati', notStored: 'Non conserviamo il PDF: lo crei ogni volta dal CV.',
} : {
  prep: 'Preparing PDF…', prepWhy: 'The first time, we load the fonts. After that it’s instant.', exact: 'This is the exact PDF. The editor page is a close approximation.', pages: n => n === 1 ? '1 page' : `${n} pages`,
  check: n => n === 1 ? 'Before you send it: 1 thing to check' : `Before you send it: ${n} things to check`, once: 'We only ask once for this CV.', anyway: 'Export anyway', fix: 'Fix it', dl: 'Download PDF', file: 'File name', done: f => `Downloaded “${f}”.`, title: 'Export PDF', close: 'Close', privacyOn: 'With the privacy-consent line', privacyOff: 'Without the privacy-consent line', notStored: 'We don’t keep the PDF: you make it from the CV each time.',
};
st.fontsReady = false; st.checked = {};
function startExport(c) {
  const ws = completeness(c), needCheck = ws.length && !st.checked[c.id];
  if (ROUND === 6 && st.variant === 'X2') { if (needCheck) { st.dialog = { type: 'expcheck' }; st.focus = '[data-act="expfix"]'; return; } return exportDownload(c, false); }
  st.exp = { state: st.fontsReady ? 'ready' : 'prep', check: needCheck };
  if (ROUND === 6 && st.variant === 'X3') st.dialog = { type: 'export' };
  st.focus = !(ROUND === 6 && st.variant !== 'X1') ? '.pplane .ib' : null;
  if (!st.fontsReady) setTimeout(() => { st.fontsReady = true; if (st.exp) { st.exp.state = 'ready'; st.focus = '[data-act="expdl"]:not([disabled]), [data-act="expfix"]'; render(); } }, 1100);
}
function exportDownload(c, fromCheck) {
  if (fromCheck) { st.checked[c.id] = true; if (st.exp) { st.exp.check = false; st.focus = '[data-act="expdl"]:not([disabled])'; return; } st.dialog = null; }
  if (ROUND === 6 && st.variant === 'X2' && !st.fontsReady) { st.busy = true; st.dialog = null; render(); setTimeout(() => { st.fontsReady = true; st.busy = false; st.toast = { msg: X().done(fileName(c)) }; st.focus = '.b-bar [data-act="export"]'; render(); }, 1100); return; }
  st.exp = null; st.dialog = null; st.toast = { msg: X().done(fileName(c)) }; st.focus = '.b-bar [data-act="export"]';
}
function checkBlock(c) {
  const ws = completeness(c), x = X();
  return `<div class="xcheck" role="group" aria-labelledby="xc-h"><b id="xc-h">${ic('alert', 'i s')}${esc(x.check(ws.length))}</b><ul>${ws.map(w => `<li>${esc(w.msg)}</li>`).join('')}</ul><p class="meta">${esc(x.once)}</p>
    <div class="dacts" style="justify-content:flex-start"><button class="btn" data-act="expfix">${esc(x.fix)}</button><button class="btn ghost" data-act="expgo">${esc(x.anyway)}</button></div></div>`;
}
function proof(c) {
  const x = X();
  if (st.exp.state === 'prep') return `<div class="xprep" role="status"><span class="spin" aria-hidden="true"></span><b>${esc(x.prep)}</b><span class="meta">${esc(x.prepWhy)}</span></div>`;
  return `<div class="pscroll xpages">${pdfPage(c)}</div>`;
}
const fileRow = c => `<div class="xfile"><span class="meta">${esc(X().file)}</span><code>${esc(fileName(c))}</code></div>`;
const dlBtn = (c, extra = '') => `<button class="btn ink" data-act="expdl" ${st.exp && (st.exp.state === 'prep' || st.exp.check) ? 'disabled' : ''} ${extra}>${ic('download', 'i s')}${esc(X().dl)}</button>`;
function exportPlane(c) {
  if (!st.exp || (ROUND === 6 && st.variant !== 'X1')) return '';
  const x = X();
  return `<div class="scrim on" data-act="expclose"></div><aside class="pplane" role="dialog" aria-modal="true" aria-labelledby="xp-h"><div class="pph"><b id="xp-h">${esc(x.title)}</b><span class="meta">${esc(TEMPLATES[tplOf(c)][st.lang])} · ${c.language.toUpperCase()}</span><span style="flex:1"></span>${dlBtn(c)}<button class="ib" data-act="expclose" aria-label="${esc(x.close)}">${ic('x', 'i s')}</button></div>
    <div class="xbar">${fileRow(c)}<span class="meta">${esc(x.exact)}</span></div>${st.exp.check ? `<div style="padding:0 18px">${checkBlock(c)}</div>` : ''}${proof(c)}</aside>`;
}

// ===================== round 7 · View sent CV =====================
const VS = () => st.lang === 'it' ? {
  stand: 'Segnaposto: la scheda candidatura si progetta con il tracker.', sentWith: 'Inviata con', view: 'Vedi il CV inviato', title: 'CV inviato', sentOn: d => `Inviato il ${d}`, rendered: t => `Ricreato con il modello di oggi (${t}). Il contenuto è quello del giorno dell’invio.`,
  frozen: 'Fissato all’invio', name: 'Nome del CV', role: 'Ruolo target', lang: 'Lingua', skills: 'Competenze', current: 'Apri il CV attuale', gone: 'Il CV originale è stato eliminato. Questa copia resta finché esiste la candidatura.', back: 'Torna alla candidatura', readonly: 'Sola lettura',
} : {
  stand: 'Stand-in: the application card is designed with the tracker.', sentWith: 'Sent with', view: 'View sent CV', title: 'Sent CV', sentOn: d => `Sent on ${d}`, rendered: t => `Rendered with today’s template (${t}). The content is as it was on the day you sent it.`,
  frozen: 'Frozen when sent', name: 'CV name', role: 'Target role', lang: 'Language', skills: 'Skills', current: 'Open the current CV', gone: 'The original CV was deleted. This copy stays as long as the application does.', back: 'Back to the application', readonly: 'Read-only',
};
const sentDate = () => new Intl.DateTimeFormat(st.lang === 'it' ? 'it-IT' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(SNAP.createdAt));
function sentFacts() {
  const v = VS();
  return `<dl class="sfacts"><dt>${esc(v.name)}</dt><dd>${esc(SNAP.cvName)}</dd><dt>${esc(v.role)}</dt><dd>${esc(SNAP.targetRole.label)}</dd><dt>${esc(v.lang)}</dt><dd>${SNAP.language.toUpperCase()}</dd><dt>${esc(v.skills)}</dt><dd>${SNAP.skills.length}</dd></dl>
    <p class="meta">${st.cvGone ? esc(v.gone) : `<a class="lnk" href="#" data-act="gocv">${esc(v.current)}: ${esc(SNAP.cvName)} ${ic('arrow', 'i s')}</a>`}</p>`;
}
function sentView() {
  const v = VS(), tpl = TEMPLATES[SNAP.template][st.lang];
  const card = `<div class="head"><h1>${st.lang === 'it' ? 'Candidature' : 'Applications'}</h1></div><p class="later" style="margin:0 0 12px">${esc(v.stand)}</p>
    <section class="panel appcard"><h2 class="ph2">${esc(SNAP.job)} <span class="meta">· ${esc(SNAP.company)}</span></h2><p class="meta">${esc(SNAP.status)} · ${esc(sentDate())}</p>
    <p>${esc(v.sentWith)} <b>${esc(SNAP.cvName)}</b> ${langTag(SNAP.language)}</p><button class="btn" data-act="sent">${ic('eye', 'i s')}${esc(v.view)}</button></section>`;
  if (!st.sentOpen) return { main: card };
  if (st.variant === 'V2') return { main: `<div class="ebar"><a class="lnk back" href="#" data-act="sentclose">${ic('back', 'i s')}${esc(v.back)}</a></div>
    <div class="head"><h1>${esc(v.title)}</h1><span class="rotag">${esc(v.readonly)}</span><span class="meta">${esc(SNAP.job)} · ${esc(SNAP.company)} · ${esc(v.sentOn(sentDate()))}</span></div>
    <div class="sgrid"><div><p class="meta" style="margin:0 0 10px">${ic('info', 'i s')} ${esc(v.rendered(tpl))}</p>${pdfPage(SNAP)}</div>
    <aside class="panel"><div class="dacts" style="justify-content:flex-start;margin:0 0 14px"><button class="btn ink" data-act="sentdl">${ic('download', 'i s')}${esc(X().dl)}</button></div>${fileRow(SNAP)}<h3 class="h3">${esc(v.frozen)}</h3>${sentFacts()}</aside></div>` };
  return { main: card, plane: `<div class="scrim on" data-act="sentclose"></div><aside class="pplane" role="dialog" aria-modal="true" aria-labelledby="sp-h"><div class="pph"><b id="sp-h">${esc(v.title)}</b><span class="meta">${esc(SNAP.company)} · ${esc(v.sentOn(sentDate()))}</span><span style="flex:1"></span><button class="btn ink" data-act="sentdl">${ic('download', 'i s')}${esc(X().dl)}</button><button class="ib" data-act="sentclose" aria-label="${esc(X().close)}">${ic('x', 'i s')}</button></div>
    <div class="xbar">${fileRow(SNAP)}<span class="meta">${esc(v.rendered(tpl))}</span></div><details class="sdet"><summary>${esc(v.frozen)}</summary>${sentFacts()}</details><div class="pscroll xpages">${pdfPage(SNAP)}</div></aside>` };
}

// ===================== round 8 · needs repair =====================
const RP = () => st.lang === 'it' ? {
  h: 'Questo CV non si apre nell’editor', p: 'Una parte dei dati salvati non rispetta il formato attuale, quindi te lo mostriamo così com’è, in sola lettura. Non si è perso nulla e ci è arrivata una segnalazione.',
  where: 'Cosa non va', copy: 'Copia tutto il testo', dl: 'Scarica i dati (JSON)', noExport: 'Esportazione e duplicazione tornano quando il CV è riparato.', saved: 'Dati salvati', still: 'Le competenze di questo CV funzionano ancora per la corrispondenza.',
} : {
  h: 'This CV can’t open in the editor', p: 'Part of its saved data doesn’t fit the current format, so we’re showing it exactly as saved, read-only. Nothing has been lost, and we’ve been told about it.',
  where: 'What doesn’t fit', copy: 'Copy all text', dl: 'Download data (JSON)', noExport: 'Export and Duplicate come back once the CV is repaired.', saved: 'Saved data', still: 'This CV’s skills still work for matching.',
};
const KEYL = { basics: 'Basics', fullName: 'Full name', headline: 'Headline', email: 'Email', phone: 'Phone', location: 'Location', city: 'City', country: 'Country', links: 'Links', summary: 'Summary', experience: 'Experience', education: 'Education', projects: 'Projects', certifications: 'Certifications', role: 'Role', organisation: 'Organisation', start: 'Start', end: 'End', description: 'Description', highlights: 'Highlights', skillIds: 'Skills', qualification: 'Qualification', institution: 'Institution', privacyConsent: 'Privacy line' };
function readable(c) {
  const bad = c.needsRepair.path, out = [];
  const val = (v, path) => { const b = path === bad; const txt = v === null || v === '' ? '—' : Array.isArray(v) ? v.join(' · ') : typeof v === 'boolean' ? (v ? 'on' : 'off') : String(v);
    return `<dd class="${b ? 'bad' : ''}">${esc(txt)}${b ? `<span class="why">${ic('alert', 'i s')}${esc(c.needsRepair.why[st.lang])}</span>` : ''}</dd>`; };
  Object.entries(c.raw).forEach(([k, v]) => {
    if (Array.isArray(v)) { if (!v.length) return; out.push(`<h3 class="h3">${esc(KEYL[k] || k)}</h3>`); v.forEach((e, i) => out.push(`<dl class="rdl">${Object.entries(e).filter(([kk]) => kk !== 'id').map(([kk, vv]) => `<dt>${esc(KEYL[kk] || kk)}</dt>${val(kk === 'skillIds' ? vv.map(x => (M.SKILL[x] || {}).en || x) : vv, `${k}.${i}.${kk}`)}`).join('')}</dl>`)); }
    else if (v && typeof v === 'object') { out.push(`<h3 class="h3">${esc(KEYL[k] || k)}</h3><dl class="rdl">${Object.entries(v).map(([kk, vv]) => `<dt>${esc(KEYL[kk] || kk)}</dt>${val(vv && typeof vv === 'object' && !Array.isArray(vv) ? Object.values(vv).filter(Boolean).join(', ') : vv, `${k}.${kk}`)}`).join('')}</dl>`); }
    else out.push(`<dl class="rdl"><dt>${esc(KEYL[k] || k)}</dt>${val(v, k)}</dl>`);
  });
  return out.join('');
}
function rawText(c) {
  const lines = JSON.stringify(c.raw, null, 2).split('\n'), needle = `"start": "${c.needsRepair.value}"`;
  return `<pre class="raw" tabindex="0" aria-label="${esc(RP().saved)}">${lines.map(l => l.includes(needle) ? `<mark>${esc(l)}</mark>   <span class="why">← ${esc(c.needsRepair.why[st.lang])}</span>` : esc(l)).join('\n')}</pre>`;
}
function repairView(c) {
  const r = RP(), T0 = t();
  return `<div class="ebar"><a class="lnk back" href="#" data-act="list">${ic('back', 'i s')}${esc(T0.allCvs)}</a></div>
    <div class="head"><h1>${esc(c.name)}</h1>${langTag(c.language)}<span class="rtag">${ic('alert', 'i s')}${st.lang === 'it' ? 'Da riparare' : 'Needs repair'}</span><span class="hacts"><button class="btn" data-act="copyraw">${ic('copy', 'i s')}${esc(r.copy)}</button><button class="btn" data-act="dlraw">${ic('download', 'i s')}${esc(r.dl)}</button><button class="btn" data-act="del" data-id="${c.id}">${ic('trash', 'i s')}${esc(T0.del)}</button></span></div>
    <div class="notice rnote" role="note">${ic('alert', 'i')}<div><b>${esc(r.h)}</b><p>${esc(r.p)}</p><p class="meta">${esc(r.noExport)} ${esc(r.still)}</p></div></div>
    <section class="panel rpanel"><h2 class="ph2">${esc(r.saved)}</h2>${st.variant === 'R2' ? readable(c) : rawText(c)}</section>`;
}

// ===================== round 9 · phone =====================
const PHONE = matchMedia('(max-width:767px)');
function readMostly(c) {
  const T0 = t(), it = st.lang === 'it';
  const skills = c.skills.filter(s => M.SKILL[s.skillId].cat !== 'spoken').map(s => `<span class="c ok">${ic('check', 'i s')}${esc(skillName(s.skillId))}${s.years != null ? ` · ${s.years} ${esc(T0.y)}` : ''}</span>`).join('');
  return `<div class="ebar"><a class="lnk back" href="#" data-act="list">${ic('back', 'i s')}${esc(T0.allCvs)}</a></div>
    <div class="head"><h1>${esc(c.name)}</h1>${langTag(c.language)}${c.id === st.activeId ? activeTag() : ''}</div>${noticeBar(c)}
    <p class="phnote">${ic('info', 'i s')}${it ? 'Sul telefono puoi controllare, esportare e scegliere il CV attivo. Per modificarlo usa un tablet o un computer.' : 'On a phone you can check, export and choose your active CV. To edit it, use a tablet or computer.'}</p>
    <div class="phacts"><button class="btn ink" data-act="export">${ic('download', 'i s')}${esc(T0.exportPdf)}</button>${c.id !== st.activeId ? `<button class="btn" data-act="makeactive" data-id="${c.id}">${esc(T0.makeActive)}</button>` : ''}<button class="btn" data-act="clone" data-id="${c.id}">${ic('copy', 'i s')}${esc(T0.duplicate)}</button></div>
    <div class="phpage">${pdfPage(c)}</div>
    <div class="phfit">${fitCard('compact')}</div>
    <section class="panel"><h2 class="ph2">${esc(T0.secSkills)} <span class="meta">${c.skills.length}</span></h2><div class="chips">${skills}</div></section>`;
}
function phoneFrame() {
  const u = new URL(location); u.searchParams.delete('frame'); u.searchParams.set('proto', '0');
  const link = (k, v, l) => { const x = new URL(location); x.searchParams.set(k, v); return `<a href="${x.search}" ${q.get(k) === v || (!q.get(k) && k === 'variant' && v === VARIANTS[0][0]) ? 'aria-current="true"' : ''}>${l}</a>`; };
  const back = new URL(location); back.searchParams.delete('frame');
  document.body.innerHTML = `<div class="pframe"><nav class="pftools">R${ROUND} · phone 390 × 844 ${VARIANTS.map(([k, l]) => link('variant', k, `${k} · ${l}`)).join('')} | ${link('screen', 'list', 'CVs list')}${link('screen', 'editor', 'Editor')} | ${link('cv', 'cv_en', 'EN CV')}${link('cv', 'cv_it', 'IT CV')} | ${link('lang', 'en', 'UI EN')}${link('lang', 'it', 'UI IT')} | <a href="${back.search}">full window</a></nav>
    <iframe src="${u.search}" title="Phone preview" width="390" height="844"></iframe></div>`;
}

// ===================== dialogs, toast =====================
function dialog() {
  if (!st.dialog) return '';
  const T0 = t();
  if (st.dialog.type === 'expcheck') {
    return `<div class="scrim on"></div><div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="xc-h">${checkBlock(cv())}</div>`;
  }
  if (st.dialog.type === 'export') {
    const c = cv(), x = X(), o = optsOf(c);
    return `<div class="scrim on"></div><div class="dlg xdlg" role="dialog" aria-modal="true" aria-labelledby="dlg-h"><h2 id="dlg-h">${esc(x.title)}</h2>
      ${st.exp.check ? checkBlock(c) : `<div class="xgrid"><div class="xthumb">${st.exp.state === 'prep' ? proof(c) : `<div class="thumbin">${pdfPage(c)}</div>`}</div><div>
        <fieldset class="fld rad"><legend class="flbl">${esc(T0.template)}</legend>${['letter', 'compact'].map(k => `<label class="chk"><input type="radio" name="xtpl" data-act="tpl" value="${k}" ${tplOf(c) === k ? 'checked' : ''}><span>${esc(TEMPLATES[k][st.lang])}</span></label>`).join('')}</fieldset>
        <label class="chk"><input type="checkbox" data-act="topt" data-k="techLine" ${o.techLine ? 'checked' : ''}><span>${st.lang === 'it' ? 'Riga “Tecnologie”' : '“Tech:” line'}</span></label><br>
        <label class="chk"><input type="checkbox" data-act="topt" data-k="skillYears" ${o.skillYears ? 'checked' : ''}><span>${st.lang === 'it' ? 'Anni accanto alle competenze' : 'Years next to skills'}</span></label>
        <p class="meta" style="margin:10px 0 0">${esc(c.content.privacyConsent ? x.privacyOn : x.privacyOff)}</p>${fileRow(c)}<p class="meta">${esc(x.notStored)}</p></div></div>
      <div class="dacts"><button class="btn" data-act="expclose">${esc(T0.cancel)}</button>${dlBtn(c)}</div>`}</div>`;
  }
  if (st.dialog.type === 'new') {
    return `<div class="scrim on"></div><div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-h"><h2 id="dlg-h">${esc(T0.newCv)}</h2>${newCvFields('nw')}
      <div class="dacts"><button class="btn" data-act="dlgcancel">${esc(T0.cancel)}</button><button class="btn ink" data-act="donew" data-p="nw">${ic('plus', 'i s')}${esc(NOCV.S[st.lang].create)}</button></div></div>`;
  }
  if (st.dialog.type === 'clone') {
    const d = st.dialog, src = byId(d.src);
    return `<div class="scrim on"></div><div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-h"><h2 id="dlg-h">${esc(T0.cloneTitle)}</h2><p class="meta">${esc(T0.cloneHelp)}</p>
      <div class="fld"><div class="fl"><label for="cl-name">${esc(T0.cloneName)}</label></div><input id="cl-name" maxlength="80" value="${esc(d.name)}"></div>
      <div class="fld"><div class="fl"><label for="cl-role">${esc(T0.cloneRole)}</label></div><select id="cl-role"><option value="">${esc(T0.noRolePick)}</option>${M.ROLES.map(r => `<option value="${r.id}" ${src.targetRoleId === r.id ? 'selected' : ''}>${esc(r[st.lang])}</option>`).join('')}</select></div>
      <div class="fld"><div class="fl"><label for="cl-lang">${esc(T0.cloneLang)}</label></div><select id="cl-lang"><option value="en" ${src.language === 'en' ? 'selected' : ''}>${esc(T0.english)}</option><option value="it" ${src.language === 'it' ? 'selected' : ''}>${esc(T0.italian)}</option></select></div>
      <div class="dacts"><button class="btn" data-act="dlgcancel">${esc(T0.cancel)}</button><button class="btn ink" data-act="doclone">${ic('copy', 'i s')}${esc(T0.cloneGo)}</button></div></div>`;
  }
  const c = byId(st.dialog.id);
  return `<div class="scrim on"></div><div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlg-h"><h2 id="dlg-h">${esc(T0.del)}</h2><p>${esc(T0.confirmDel(c.name))}</p>
    <div class="dacts"><button class="btn" data-act="dlgcancel">${esc(T0.cancel)}</button><button class="btn ink" data-act="dodel" data-id="${c.id}">${ic('trash', 'i s')}${esc(T0.del)}</button></div></div>`;
}
function toast() {
  if (!st.toast) return '';
  const T0 = t();
  return `<div class="toast" role="status">${esc(st.toast.msg)}${st.toast.undo ? `<button class="lnk" data-act="undo">${esc(T0.undo)}</button>` : ''}${st.toast.makeActive && st.toast.makeActive !== st.activeId ? `<button class="lnk" data-act="makeactive" data-id="${st.toast.makeActive}">${esc(T0.makeActive)}</button>` : ''}<button class="ib" data-act="closetoast" aria-label="${esc(T0.dismiss)}">${ic('x', 'i s')}</button></div>`;
}

// ===================== render =====================
function render() {
  document.documentElement.lang = st.lang;
  document.documentElement.dataset.theme = st.theme;
  const a = document.activeElement, keepId = a && a.id && !st.focus ? a.id : null;
  if (!st.cvs.length) st.screen = 'list';
  let page, plane = false, planeHtml = '';
  if (ROUND === 7) { const r = sentView(); return paint(r.main, false, r.plane || ''); }
  if (cv() && cv().needsRepair && st.screen === 'editor') return paint(repairView(cv()), false, '');
  if (ROUND === 9 && st.variant === 'P1' && PHONE.matches && st.screen === 'editor') return paint(readMostly(cv()), false, exportPlane(cv()));
  if (ROUND === 4 && st.page !== 'cvs') { const r = { search: searchNoCv, applynext: applyNextNoCv, insights: insightsNoCv }[st.page](); page = r.main; planeHtml = r.plane || ''; plane = !!r.plane; return paint(page, plane, planeHtml); }
  if (ROUND === 4 && st.screen === 'list') { page = st.cvs.length ? listB() : cvsEmpty(); return paint(page, false, ''); }
  if (TPL_OF_VARIANT[st.variant] && !st.tplSynced) { st.cvs.forEach(x => { x.template = TPL_OF_VARIANT[st.variant]; }); st.tplSynced = true; }
  if (st.variant === 'C') page = st.cvs.length ? editorC() : listA();
  else if (st.screen === 'list') page = st.variant === 'A' ? listA() : listB();
  else if (st.variant === 'A') page = editorA();
  else { const r = editorB(({ B: 'insp', B1: 'insp', B2: 'tray', B3: 'tabs' }[st.variant] || 'tray')); page = r.main; planeHtml = r.plane; plane = true; }
  paint(page, plane, planeHtml);
}
function paint(page, plane, planeHtml) {
  const a = document.activeElement, keepId = a && a.id && !st.focus ? a.id : null;
  document.getElementById('app').innerHTML = `${topbar()}<div class="app v${st.variant} ${plane ? 'withplane' : ''}">${rail()}<main class="main" id="main">${page}</main>${planeHtml}</div>${tabbar()}${dialog()}${toast()}<div class="sr" aria-live="polite" id="live">${esc(st.live)}</div>`;
  if (!CSS.supports('field-sizing', 'content')) document.querySelectorAll('textarea.pi').forEach(autoGrow);
  document.querySelectorAll('.phpage').forEach(w => { const pg = w.querySelector('.paper'); if (pg) pg.style.zoom = (w.clientWidth / 780).toFixed(3); });
  if (st.focus) { const el = document.querySelector(st.focus); if (el) el.focus(); st.focus = null; }
  else if (st.dialog) document.querySelector('.dlg input, .dlg button.ink')?.focus();
  else if (keepId) { const el = document.getElementById(keepId); if (el) { el.focus(); if (el.setSelectionRange && el.type !== 'number' && el.type !== 'email' && el.type !== 'url') { const n = el.value.length; el.setSelectionRange(n, n); } } }
  renderSwitcher();
}
function autoGrow(el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }
function renderSwitcher() {
  const i = VARIANTS.findIndex(v => v[0] === st.variant), c = cv();
  const s = c && c.needsRepair ? { variant: st.variant, cv: { id: c.id, name: c.name, needsRepair: c.needsRepair }, raw: c.raw } : ROUND === 7 ? { variant: st.variant, snapshot: { ...SNAP, content: '…', cvId: st.cvGone ? null : SNAP.cvId } } : c ? { variant: st.variant, screen: st.screen, lang: st.lang, role: st.role, cap: cap(), activeCv: st.activeId, cv: { id: c.id, name: c.name, language: c.language, targetRoleId: c.targetRoleId, template: c.template, clonedFrom: c.clonedFrom, updatedAt: c.updatedAt },
    cv_skill: c.skills.map(x => ({ skill: M.SKILL[x.skillId].en, years: x.years, level: x.level })), completeness: completeness(c).map(w => w.path), marketFit: (() => { const f = fitFor(c, st.scope); return f.status === 'ok' ? { scope: st.scope, pool: f.pool, value: +f.value.toFixed(3), covered: f.covered.length } : f; })(),
    content: c.content } : {};
  const open = document.querySelector('#proto details')?.open;
  document.getElementById('proto').innerHTML = `<button data-sw="-1" aria-label="Previous variant">◀</button><span class="lbl">R${ROUND} · ${VARIANTS[i][0]} · ${VARIANTS[i][1]}</span><button data-sw="1" aria-label="Next variant">▶</button>
    ${ROUND === 4 ? `<select data-pr="page" aria-label="Page">${[['cvs', 'CVs page'], ['search', 'Search'], ['applynext', 'Apply next'], ['insights', 'Market insights']].map(([k, l]) => `<option value="${k}" ${st.page === k ? 'selected' : ''}>${l}</option>`).join('')}</select><select data-pr="nocv" aria-label="No-CV state"><option value="none" ${st.noCv === 'none' ? 'selected' : ''}>no CV at all</option><option value="noactive" ${st.noCv === 'noactive' ? 'selected' : ''}>CVs, none active</option></select>` : ''}
    ${ROUND === 7 ? `<label style="display:inline-flex;gap:4px;align-items:center;padding:0 8px"><input type="checkbox" data-pr="gone" ${st.cvGone ? 'checked' : ''}>original CV deleted</label>` : ''}
    ${st.variant !== 'C' && ROUND !== 4 && ROUND !== 7 ? `<select data-pr="screen" aria-label="Screen"><option value="list" ${st.screen === 'list' ? 'selected' : ''}>CVs list</option><option value="editor" ${st.screen === 'editor' ? 'selected' : ''}>Editor</option></select>` : ''}
    <select data-pr="cv" aria-label="CV">${st.cvs.map(x => `<option value="${x.id}" ${x.id === st.cvId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
    <select data-pr="role" aria-label="Account role">${['guest', 'member', 'owner'].map(r => `<option ${r === st.role ? 'selected' : ''}>${r}</option>`).join('')}</select>
    <button data-pr="fail" aria-label="Make the next save fail" title="Fail next save" style="width:auto;padding:0 10px">${st.saveFail ? 'save will fail' : 'fail save'}</button>
    <button data-pr="theme" aria-label="Toggle theme" title="Theme">${st.theme === 'dark' ? '☾' : '☀'}</button>
    <details ${open ? 'open' : ''}><summary>state (what core/cv holds)</summary><pre>${esc(JSON.stringify(s, null, 2))}</pre></details>`;
}
function syncUrl() { const u = new URL(location); u.searchParams.set('round', ROUND); if (ROUND === 4) u.searchParams.set('page', st.page); u.searchParams.set('variant', st.variant); u.searchParams.set('screen', st.screen); u.searchParams.set('lang', st.lang); u.searchParams.set('theme', st.theme); u.searchParams.set('cv', st.cvId); history.replaceState(null, '', u); }
function setVariant(d) { const i = VARIANTS.findIndex(v => v[0] === st.variant); st.variant = VARIANTS[(i + d + VARIANTS.length) % VARIANTS.length][0]; st.sel = null; st.ptab = null; st.tplSynced = false; st.previewOpen = false; syncUrl(); render(); }

// ===================== events =====================
let saveTimer;
function paintSave() { const el = document.getElementById('save'); if (el) el.outerHTML = saveStatus(); }
function markSaving() {
  st.saveState = 'saving'; paintSave(); clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (st.saveFail) { st.saveState = 'failed'; paintSave(); saveTimer = setTimeout(() => { st.saveFail = false; markSaving(); renderSwitcher(); }, 3000); return; }
    st.saveState = 'saved'; st.savedAt = new Date().toLocaleTimeString(st.lang === 'it' ? 'it-IT' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' }); paintSave(); renderSwitcher();
  }, 700);
}
window.addEventListener('beforeunload', e => { if (st.saveState === 'saving' || st.saveState === 'failed') { e.preventDefault(); e.returnValue = ''; } });
// The bar above the page names the focused field, its counter near the limit, and its completeness warning.
function paintFstat(el) {
  const fs = document.getElementById('fstat'); if (!fs) return;
  if (!el || !el.dataset || !el.dataset.path || !el.closest('.paper')) { fs.innerHTML = ''; return; }
  const max = +el.getAttribute('maxlength'), n = el.value.length, near = max && n >= max * .8;
  const w = warnFor(cv(), el.dataset.path);
  fs.innerHTML = `<b>${esc(el.dataset.label)}</b>${near ? ` · <span class="${n >= max ? 'max' : ''}">${esc(t().counter(nf().format(n), nf().format(max)))}</span>` : ''}${w ? ` · ${ic('alert', 'i s')}${esc(w.msg)}` : ''}`;
}
document.addEventListener('focusin', e => paintFstat(e.target));
document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('setd')) st.setOpen = e.target.open; }, true);
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.pk) { st.pk = { ctx: el.dataset.pk, q: el.value, idx: 0 }; render(); return; }
  if (el.dataset.path) {
    const c = cv(); setPath(c, el.dataset.path, el.value.trim() === '' ? (el.dataset.path.includes('.highlights.') ? '' : null) : el.value);
    const wasNotice = !!translateNotice(c); touch(c);
    if (el.classList.contains('pi') && !CSS.supports('field-sizing', 'content')) autoGrow(el);
    const max = +el.getAttribute('maxlength'), cc = document.getElementById(el.id + '-c');
    if (cc && max) { const n = el.value.length; cc.textContent = n >= max * .8 ? t().counter(nf().format(n), nf().format(max)) : ''; cc.classList.toggle('on', n >= max * .8); cc.classList.toggle('max', n >= max); }
    const p = el.dataset.path.split('.'), sum = document.getElementById('sum-' + p[1]);
    if (sum && SECTIONS[p[0]]) sum.textContent = entryTitle(p[0], c.content[p[0]].find(x => x.id === p[1]));
    const prev = document.getElementById('cprev'); if (prev && st.pane === 'preview') prev.innerHTML = pdfPage(c);
    if (wasNotice) document.querySelector('.notice')?.remove();
    paintFstat(el); markSaving(); return;
  }
  if (el.dataset.cvfield === 'name') { cv().name = el.value || cv().name; touch(cv()); markSaving(); }
});
document.addEventListener('change', e => {
  const el = e.target, c = cv();
  if (el.dataset.path && el.tagName === 'SELECT') { setPath(c, el.dataset.path, el.value); touch(c); markSaving(); return; }
  if (el.dataset.pr === 'screen') { st.screen = el.value; syncUrl(); return render(); }
  if (el.dataset.pr === 'cv') { st.cvId = el.value; st.sel = null; syncUrl(); return render(); }
  if (el.dataset.pr === 'gone') { st.cvGone = el.checked; return render(); }
  if (el.dataset.pr === 'page') { st.page = el.value; st.screen = 'list'; syncUrl(); return render(); }
  if (el.dataset.pr === 'nocv') { st.noCv = el.value; st.cvs = el.value === 'none' ? [] : M.clone(M.CVS).map(x => ({ ...x, template: 'letter' })); st.activeId = null; st.screen = 'list'; return render(); }
  if (el.dataset.pr === 'role') { st.role = el.value; st.capMsg = null; return render(); }
  switch (el.dataset.act) {
    case 'active': if (el.value === '__new') { st.dialog = { type: 'new' }; break; } st.activeId = el.value; st.toast = { msg: t().nowActive(byId(el.value).name) }; break;
    case 'role': setRole(+el.value); st.focus = '#' + el.id; break;
    case 'cvlang': c.language = el.value; touch(c); st.focus = '#f-lang'; break;
    case 'privacy': c.content.privacyConsent = el.checked; touch(c); break;
    case 'tpl': c.template = el.value; touch(c); st.focus = el.id ? '#f-tpl' : `[name="xtpl"][value="${el.value}"]`; break;
    case 'topt': optsOf(c)[el.dataset.k] = el.checked; touch(c); st.focus = `[data-act="topt"][data-k="${el.dataset.k}"]`; break;
    case 'ongoing': { const en = c.content[el.dataset.sec].find(x => x.id === el.dataset.id); en.end = el.checked ? null : (en.start || M.TODAY); touch(c); st.focus = `[data-act="ongoing"][data-id="${en.id}"]`; break; }
    case 'years': { const s = c.skills.find(x => x.skillId === +el.dataset.skill); const v = el.value === '' ? null : Math.max(0, Math.min(40, Math.round(+el.value))); s.years = v; touch(c); markSaving(); st.focus = `[data-act="years"][data-skill="${s.skillId}"]`; break; }
    case 'level': { const s = c.skills.find(x => x.skillId === +el.dataset.skill); s.level = el.value || null; touch(c); markSaving(); st.focus = `[data-act="level"][data-skill="${s.skillId}"]`; break; }
    default: return;
  }
  render();
});
document.addEventListener('click', e => {
  const sw = e.target.closest('[data-sw]'); if (sw) return setVariant(+sw.dataset.sw);
  if (e.target.closest('[data-pr="fail"]')) { st.saveFail = !st.saveFail; return renderSwitcher(); }
  if (e.target.closest('[data-pr="theme"]')) { st.theme = st.theme === 'dark' ? 'light' : 'dark'; syncUrl(); return render(); }
  const pick = e.target.closest('[data-pick]'); if (pick) { addSkill(+pick.dataset.pick, pick.dataset.ctx); st.focus = '#pk-' + pick.dataset.ctx.replace(/[^a-z0-9]/gi, '-'); st.pk = { ctx: pick.dataset.ctx, q: '', idx: 0 }; return render(); }
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, sec = el.dataset.sec, id = el.dataset.id, c = cv();
  if (['select', 'deselect'].includes(act) && /^[AC]$/.test(st.variant)) return;
  if (act === 'select' && e.target.closest('input,textarea') && st.sel && st.sel.id === (el.dataset.entry || id)) return;
  if (el.tagName === 'A') e.preventDefault();
  st.capMsg = act === 'new' || act === 'clone' ? st.capMsg : null;
  switch (act) {
    case 'lang': st.lang = el.dataset.v; syncUrl(); break;
    case 'list': st.screen = 'list'; st.sel = null; syncUrl(); break;
    case 'open': st.cvId = id; st.screen = 'editor'; st.sel = null; st.previewOpen = false; syncUrl(); break;
    case 'new': if (ROUND >= 2) { if (st.cvs.length >= cap()) { st.capMsg = 'new'; break; } st.dialog = { type: 'new' }; break; } newCv(); syncUrl(); break;
    case 'donew': { const pf = el.dataset.p; newCv({ name: document.getElementById(pf + '-name').value.trim(), language: document.querySelector(`[name="${pf}-lang"]:checked`).value, roleId: +document.getElementById(pf + '-role').value }); st.dialog = null; syncUrl(); break; }
    case 'nav': st.page = el.dataset.v; st.screen = 'list'; st.sel = null; syncUrl(); break;
    case 'gocvs': st.page = 'cvs'; st.screen = 'list'; break;
    case 'job': st.job = +el.dataset.v; st.focus = `tr[data-v="${st.job}"]`; break;
    case 'clone': if (st.cvs.length >= cap()) { st.capMsg = 'clone'; break; } st.cvId = id || c.id; st.dialog = { type: 'clone', src: st.cvId, name: byId(st.cvId).name + t().copySuffix }; break;
    case 'doclone': doClone({ name: document.getElementById('cl-name').value || byId(st.dialog.src).name, roleId: +document.getElementById('cl-role').value, language: document.getElementById('cl-lang').value }); syncUrl(); break;
    case 'del': st.dialog = { type: 'delete', id }; break;
    case 'dodel': deleteCv(id); syncUrl(); break;
    case 'dlgcancel': st.dialog = null; break;
    case 'makeactive': st.activeId = id; st.toast = { msg: t().nowActive(byId(id).name) }; break;
    case 'closetoast': st.toast = null; break;
    case 'undo': { const u = st.toast.undo; c.content[u.sec].splice(u.i, 0, u.e); st.toast = null; st.focus = `[data-entry="${u.e.id}"] .ehead-btn, [data-entry="${u.e.id}"] [data-focus-entry]`; break; }
    case 'expand': st.expanded[sec] = st.expanded[sec] === id ? null : id; st.focus = `[data-entry="${id}"] .ehead-btn`; break;
    case 'add': addEntry(sec); break;
    case 'rm': removeEntry(sec, id); break;
    case 'move': moveEntry(sec, id, +el.dataset.d); break;
    case 'sortdate': sortByDate(sec); st.focus = `[data-act="sortdate"][data-sec="${sec}"]`; break;
    case 'addhl': { const en = c.content[sec].find(x => x.id === id); en.highlights.push(''); touch(c); st.focus = '#' + fid(`${sec}.${id}.highlights.${en.highlights.length - 1}`); break; }
    case 'rmhl': { const en = c.content[sec].find(x => x.id === id); en.highlights.splice(+el.dataset.i, 1); touch(c); st.focus = `[data-act="addhl"][data-id="${id}"]`; break; }
    case 'addlink': c.content.basics.links.push({ id: M.newId(), label: null, url: null }); st.focus = '#' + fid(`basics.links.${c.content.basics.links.slice(-1)[0].id}.label`); break;
    case 'untag': untag(sec, id, +el.dataset.skill); st.focus = `#pk-tag-${sec}-${id}`; break;
    case 'rmskill': removeSkill(+el.dataset.skill); st.focus = '#pk-cv'; break;
    case 'suggest': { const s = c.skills.find(x => x.skillId === +el.dataset.skill); s.years = +el.dataset.v; touch(c); st.focus = `[data-act="years"][data-skill="${s.skillId}"]`; break; }
    case 'addgap': addSkill(+el.dataset.skill, 'cv'); st.toast = { msg: t().added(skillName(+el.dataset.skill)) }; break;
    case 'scope': st.scope = el.dataset.v; st.focus = `[data-act="scope"][data-v="${st.scope}"]`; break;
    case 'dismiss': st.dismissed[c.id] = true; break;
    case 'preview': st.previewOpen = true; st.focus = '.pplane .ib'; break;
    case 'closepreview': st.previewOpen = false; st.focus = '[data-act="preview"]'; break;
    case 'export': if (ROUND < 6) { st.toast = { msg: st.lang === 'it' ? 'Prototipo: l’esportazione si decide più avanti.' : 'Prototype: export is decided later in this prototype.' }; break; } startExport(c); break;
    case 'expgo': exportDownload(c, true); break;
    case 'expfix': { const w = completeness(c)[0]; st.exp = null; st.dialog = null; if (w.id) st.sel = { kind: 'entry', section: w.path.split('.')[0], id: w.id }; st.focus = '#' + fid(w.path); break; }
    case 'expclose': st.exp = null; st.dialog = null; st.focus = '.b-bar [data-act="export"]'; break;
    case 'expdl': exportDownload(c, false); break;
    case 'details': st.detailsOpen = !st.detailsOpen; st.focus = st.detailsOpen ? '.insp .dclose' : '.dbtn'; break;
    case 'sent': st.sentOpen = true; st.focus = st.variant === 'V1' ? '.pplane .ib' : '.back'; break;
    case 'sentclose': st.sentOpen = false; st.focus = '[data-act="sent"]'; break;
    case 'sentdl': st.toast = { msg: X().done(fileName(SNAP)) }; break;
    case 'gocv': st.sentOpen = false; location.search = '?round=6&variant=X1&cv=cv_en'; return;
    case 'copyraw': st.toast = { msg: st.lang === 'it' ? 'Testo copiato.' : 'Text copied.' }; break;
    case 'dlraw': st.toast = { msg: st.lang === 'it' ? 'Scaricato “Backend-EN-saved-data.json”.' : 'Downloaded “Backend-EN-saved-data.json”.' }; break;
    case 'tab': st.tab = el.dataset.v; st.focus = `#tab-${st.tab}`; break;
    case 'pane': st.pane = el.dataset.v; break;
    case 'ptab': st.ptab = el.dataset.v; st.focus = `#ptab-${st.ptab}`; break;
    case 'nextwarn': {
      const ws = completeness(c), cur = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.path;
      const i = ws.findIndex(w => w.path === cur), w = ws[(i + 1) % ws.length];
      if (w.id) { const sec = w.path.split('.')[0]; st.sel = { kind: 'entry', section: sec, id: w.id }; st.ptab = 'entry'; }
      st.focus = '#' + fid(w.path); break;
    }
    case 'select': {
      const kind = el.dataset.kind;
      if (kind === 'entry') { const box = el.closest('[data-entry]'); st.sel = { kind, section: box.dataset.sec, id: box.dataset.entry }; st.ptab = 'entry'; }
      else { st.sel = { kind }; st.ptab = 'skills'; }
      if (e.target.closest('input,textarea')) st.focus = '#' + e.target.id;
      else if (el.dataset.focusdate) { const se = st.sel; st.focus = '#' + fid(`${se.section}.${se.id}.${se.section === 'certifications' ? 'issued' : 'start'}`); }
      else if (kind === 'skills') st.focus = '#pk-cv';
      break;
    }
    case 'deselect': st.sel = null; st.ptab = null; break;
    default: return;
  }
  render();
});
document.addEventListener('keydown', e => {
  const pk = e.target.dataset && e.target.dataset.pk;
  if (pk) {
    const res = pickerResults(pk);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); st.pk.idx = Math.max(0, Math.min(res.length - 1, st.pk.idx + (e.key === 'ArrowDown' ? 1 : -1))); render(); return; }
    if (e.key === 'Enter' && res[st.pk.idx]) { e.preventDefault(); addSkill(res[st.pk.idx].id, pk); st.pk = { ctx: pk, q: '', idx: 0 }; st.focus = '#' + e.target.id; render(); return; }
    if (e.key === 'Escape') { st.pk = { ctx: null, q: '', idx: 0 }; st.focus = '#' + e.target.id; render(); return; }
    return;
  }
  if (e.key === 'Escape') {
    if (st.dialog) { st.dialog = null; st.exp = null; render(); return; }
    if (st.previewOpen) { st.previewOpen = false; st.focus = '[data-act="preview"]'; render(); return; }
    if (st.detailsOpen && !st.exp) { st.detailsOpen = false; st.focus = '.dbtn'; render(); return; }
    if (st.sentOpen) { st.sentOpen = false; st.focus = '[data-act="sent"]'; render(); return; }
    if (st.exp) { st.exp = null; st.focus = '.b-bar [data-act="export"]'; render(); return; }
  }
  const entry = e.target.closest && e.target.closest('[data-entry]');
  if (entry && e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault(); moveEntry(entry.dataset.sec, entry.dataset.entry, e.key === 'ArrowUp' ? -1 : 1);
    st.focus = `[data-entry="${entry.dataset.entry}"] .ehead-btn, [data-entry="${entry.dataset.entry}"] [data-focus-entry]`; render(); return;
  }
  const tab = e.target.closest && e.target.closest('[role=tab]');
  if (tab && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
    e.preventDefault(); const all = [...document.querySelectorAll('[role=tab]')], i = all.indexOf(tab), n = all[(i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length];
    st.tab = n.dataset.v; st.focus = '#' + n.id; render(); return;
  }
  if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) return;
  if (tab) return;
  if (e.key === 'ArrowLeft') setVariant(-1);
  if (e.key === 'ArrowRight') setVariant(1);
});
PHONE.addEventListener('change', () => render());
if (FRAME) phoneFrame(); else render();
