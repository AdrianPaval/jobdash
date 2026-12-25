// PROTOTYPE, THROWAWAY. "Prototype the Applications page" (issue 33).
// Steps: 1 the list row and its strip · 2 an application's page, or a plane · 3 what marks a sent job on Search
// 4 the "Mark as sent" dialog · 5 editing the history, undo, "Change the CV sent" · 6 notes and next step
// 7 Apply next: external rows, "Add a job by hand", "No longer listed" · 8 empty, cap and delete states (use the last menu in the pink bar).
// 9 the result: every choice together, and the default. Order, states and copy come from ADR 0029. Everything is in memory; reload to start again.
const STEPS = {
  1: { name: 'List row', v: [['A', 'Strip under the title'], ['B', 'Stations as columns'], ['C', 'Date-led, history folds out'], ['D', 'Date-led, with the strip (C + A)']] }, // picked: A (owner, 2026-12-24)
  2: { name: 'Page or plane', v: [['A', 'Its own page'], ['B', 'A plane beside the list']] }, // picked: A
  3: { name: 'Mark of a sent job', v: [['A', 'The strip’s last stop'], ['B', 'A square postal label'], ['C', 'Words only']] }, // picked: A
  4: { name: 'Mark as sent', v: [['A', 'One CV field'], ['B', 'The likely CVs as choices']] }, // picked: A
  5: { name: 'Edit history', v: [['A', 'On the strip'], ['B', 'A dialog'], ['C', 'An open log']] }, // picked: B
  6: { name: 'Notes and next step', v: [['A', 'Next step edits in its card'], ['B', 'Next step in a dialog'], ['C', 'Next step across the top']] }, // picked: C
  7: { name: 'Apply next', v: [['A', 'Actions under the title'], ['B', 'One button, the rest in a menu']] }, // picked: B
  8: { name: 'Empty, cap, delete', v: [['A', 'Plain sheet'], ['B', 'With an example strip']] }, // picked: A
  9: { name: 'The result', v: [['✓', 'All the choices together']] },
};
const P = {
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  queue: '<path d="M10 12h11"/><path d="M10 18h11"/><path d="M10 6h11"/><path d="M4 10h2"/><path d="M4 6h1v4"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  chart: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  check: '<path d="M20 6 9 17l-5-5"/>', x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', up: '<path d="m18 15-6-6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', chev: '<path d="m9 18 6-6-6-6"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>', back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>', arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  sort: '<path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="M11 4h10"/><path d="M11 8h7"/><path d="M11 12h4"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', cal: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>', undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
};
const ic = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const q = new URLSearchParams(location.search);
const st = { step: +(q.get('step') || 9), v: q.get('v') || 'A', lang: q.get('lang') || 'en', theme: q.get('theme') || 'light', view: q.get('view') || 'active', apps: MOCK.clone(MOCK.APPS), open: {}, focus: null, app: q.get('app') || null, page: q.get('page') || null, sel: q.get('sel') || 'bright', sheet: !!q.get('open'), saved: MOCK.clone(MOCK.SAVED), toast: null, dlg: null, edit: null, nsEdit: false, menu: null, mock: q.get('mock') || 'full', capped: false };
if (!STEPS[st.step]) st.step = 9;
if (!st.app && !st.page) st.app = { 5: 'tessera', 6: 'bright' }[st.step] || null;
if (!STEPS[st.step].v.some(x => x[0] === st.v)) st.v = STEPS[st.step].v[0][0];
if (q.get('proto') === '0') document.documentElement.classList.add('noproto');
if (q.get('hist')) st.open[q.get('hist')] = true;

// Step 8's situations
function applyMock() {
  st.apps = MOCK.clone(MOCK.APPS); st.saved = MOCK.clone(MOCK.SAVED); st.capped = false; st.dlg = null; st.toast = null;
  if (st.mock === 'none') st.apps = [];
  if (st.mock === 'nothing') { st.apps = []; st.saved = []; }
  if (st.mock === 'finished') st.apps = st.apps.filter(a => ['rejected', 'withdrawn'].includes(a.events[a.events.length - 1].status));
  if (st.mock === 'active') st.apps = st.apps.filter(a => !['rejected', 'withdrawn'].includes(a.events[a.events.length - 1].status));
}
applyMock();
const t = () => TXT[st.lang];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const loc = v => v && typeof v === 'object' ? v[st.lang] : v || '';
const D = iso => new Date(iso + 'T12:00:00Z');
const fmt = (iso, o) => new Intl.DateTimeFormat(st.lang === 'it' ? 'it-IT' : 'en-GB', { timeZone: 'Europe/Rome', ...o }).format(D(iso));
const dm = iso => fmt(iso, { day: 'numeric', month: 'short' });
const between = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const last = a => a.events[a.events.length - 1];
const since = a => between(last(a).on, MOCK.TODAY);
const quiet = a => last(a).status === 'applied' && since(a) >= 21;
const isActive = a => a.events && ['applied', 'interviewing', 'offer'].includes(last(a).status);
const late = a => a.next && a.next.on < MOCK.TODAY;
const list = v => v === 'active'
  ? st.apps.filter(isActive).sort((a, b) => (a.next ? 0 : 1) - (b.next ? 0 : 1) || (a.next ? a.next.on.localeCompare(b.next.on) : last(a).on.localeCompare(last(b).on)))
  : st.apps.filter(a => !isActive(a)).sort((a, b) => last(b).on.localeCompare(last(a).on));
const byId = id => st.apps.find(a => a.id === id);
const rowV = () => st.step === 1 ? st.v : 'A';
const href = a => `?step=${st.step}&v=${st.v}&app=${a.id}`;

// ---------- shell ----------
const CVN = 'Frontend · EN (demo)';
const cvSelect = id => `<select id="${id}" aria-label="${t().activeCv}"><option>${CVN}</option></select>`;
const langSeg = () => `<span class="seg" role="group" aria-label="${t().lang}">${['en', 'it'].map(l => `<button id="lang-${l}" data-act="lang" data-v="${l}" aria-pressed="${st.lang === l}">${l.toUpperCase()}</button>`).join('')}</span>`;
const topbar = () => `<header class="topbar"><span class="logo">jobdash</span>${cvSelect('cv-top')}${langSeg().replaceAll('id="lang-', 'id="tlang-')}</header>`;
const pageNow = () => st.page || ({ 3: 'search', 4: 'queue', 7: 'queue' }[st.step] || 'apps');
const queueN = () => st.saved.filter(x => !x.closed).length;
function rail() {
  const T = t(), n = (i, l, pg, c) => { const cur = pg === pageNow(); return `<a class="nv" href="#" data-act="page" data-v="${pg}" ${cur ? 'aria-current="page"' : ''}>${ic(i)}<span class="lbl">${l}</span>${c ? `<span class="sr">, </span><span class="cnt">${c}</span>` : ''}</a>`; };
  return `<nav class="rail" aria-label="${T.main}"><div class="logo">jobdash</div>${n('search', T.search, 'search')}${n('queue', T.applyNext, 'queue', queueN())}${n('mail', T.applications, 'apps')}${n('chart', T.insights, 'x')}${n('file', T.cvs, 'x')}<div class="rail-foot"><label for="cv-rail">${T.activeCv}</label>${cvSelect('cv-rail')}<span class="rl">${T.lang}</span>${langSeg()}</div></nav>`;
}
const tabbar = () => { const T = t(), a = (i, l, pg, c) => `<a href="#" data-act="page" data-v="${pg}" ${pg === pageNow() ? 'aria-current="page"' : ''}>${ic(i)}<span>${l}</span>${c ? `<span class="sr">, </span><span class="cnt">${c}</span>` : ''}</a>`; return `<nav class="tabbar" aria-label="${T.main}">${a('search', T.search, 'search')}${a('queue', T.applyNext, 'queue', queueN())}${a('mail', T.applications, 'apps')}${a('more', T.more, 'x')}</nav>`; };

// ---------- shared marks ----------
const extTag = a => a.ext ? `<span class="xtag">${t().external}</span>` : '';
const goneLine = a => a.closed && isActive(a) ? `<span class="mk">${ic('info', 'i s')}${esc(t().gone(dm(a.closed)))}</span>` : '';
const sinceText = a => quiet(a) ? `<b class="quiet">${ic('clock', 'i s')}${esc(t().noReply(since(a)))}</b>` : `<span>${esc(t().ago(since(a)))}</span>`;
const titleLink = a => `<a class="at" href="${href(a)}" data-act="openapp" data-id="${a.id}" ${st.app === a.id && st.step > 1 ? 'aria-current="true"' : ''} id="a-${a.id}">${esc(a.title)}</a>`;
const lateTag = a => late(a) ? `<span class="late">${t().overdue}</span>` : '';

// ---------- A · a strip under the title, in the order things happened ----------
// Going back is one more stop to the right, never an edit to an earlier one.
function strip(a, ago, foldable) {
  const n = a.events.length, fold = foldable && n > 5;
  if (fold) { const cut = n - 3, keep = [0, n - 2, n - 1]; return `<ol class="strip" aria-label="${t().history}">${keep.map(i => { const e = a.events[i]; return `<li class="${i === n - 1 ? 'cur' : ''} s-${e.status}"><span class="dot" aria-hidden="true"></span><span class="sl">${t().st[e.status]}</span><span class="sd">${dm(e.on)}</span></li>${i === 0 ? `<li class="fold"><span class="dots" aria-hidden="true"></span><span class="sl">${t().moreMoves(cut)}</span></li>` : ''}`; }).join('')}</ol>`; }
  return `<ol class="strip" aria-label="${t().history}">${a.events.map((e, i) => `<li class="${i === n - 1 ? 'cur' : ''} s-${e.status}"><span class="dot" aria-hidden="true"></span><span class="sl">${t().st[e.status]}</span><span class="sd">${dm(e.on)}${ago && i === n - 1 && !quiet(a) ? ` · ${t().ago(since(a))}` : ''}</span></li>`).join('')}</ol>`;
}
const rowA = a => `<li class="ra ${st.app === a.id && isPlane() ? 'on' : ''}">
  <div class="ra-t"><div>${titleLink(a)} ${extTag(a)}</div><div class="meta">${esc(a.company)}${a.where ? ` · ${esc(a.where)}` : ''}</div></div>
  <div class="ra-s">${strip(a, false, true)}<div class="meta ra-m">${sinceText(a)}${goneLine(a)}</div></div>
  ${isActive(a) ? `<div class="ra-n">${a.next ? `<div class="nd ${late(a) ? 'islate' : ''}">${dm(a.next.on)} ${lateTag(a)}</div><div class="nl">${esc(loc(a.next.label))}</div>` : `<span class="meta">${t().noNext}</span>`}</div>` : ''}</li>`;

// ---------- B · a table whose columns are the stations ----------
function tableB(apps, view) {
  const T = t(), cols = view === 'active' ? ['applied', 'interviewing', 'offer'] : ['applied', 'interviewing', 'offer', 'out'];
  const cell = (a, c) => {
    const hits = a.events.filter(e => c === 'out' ? ['rejected', 'withdrawn'].includes(e.status) : e.status === c), cur = hits.includes(last(a));
    if (!hits.length) return `<td class="bs none"><span aria-hidden="true">–</span></td>`;
    const h = hits[hits.length - 1];
    return `<td class="bs ${cur ? 'cur' : ''}"><span class="bd">${c === 'out' ? `${T.st[h.status]} ` : ''}${dm(h.on)}</span>${hits.length > 1 ? `<span class="meta bx">${T.again} · ${dm(hits[0].on)}</span>` : ''}${cur ? `<span class="meta bx">${quiet(a) ? T.noReply(since(a)) : T.ago(since(a))}</span>` : ''}</td>`;
  };
  return `<div class="bwrap"><table class="tb"><thead><tr><th scope="col">${T.cols.job}</th>${cols.map(c => `<th scope="col">${c === 'out' ? T.finished : T.st[c]}</th>`).join('')}${view === 'active' ? `<th scope="col">${T.nextStep}</th>` : ''}</tr></thead><tbody>${apps.map(a => `<tr><th scope="row">${titleLink(a)} ${extTag(a)}<div class="meta">${esc(a.company)}</div>${goneLine(a)}</th>${cols.map(c => cell(a, c)).join('')}${view === 'active' ? `<td class="bn">${a.next ? `<b>${dm(a.next.on)}</b> ${lateTag(a)}<div>${esc(loc(a.next.label))}</div>` : `<span class="meta">–</span>`}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}

// ---------- C · the figure the list is ordered by leads the row; the history folds out as a log ----------
function rowC(a) {
  const T = t(), n = a.events.length, open = st.open[a.id];
  const fig = a.next && isActive(a) ? `<span class="cf">${fmt(a.next.on, { day: 'numeric' })}</span><span class="cu">${fmt(a.next.on, { month: 'short' })}</span>` : isActive(a) ? `<span class="cf dim">${since(a)}</span><span class="cu">${T.unitDays(since(a))}</span>` : `<span class="cf dim">${fmt(last(a).on, { day: 'numeric' })}</span><span class="cu">${fmt(last(a).on, { month: 'short' })}</span>`;
  const lead = a.next && isActive(a) ? `<div class="cl"><b>${esc(loc(a.next.label))}</b> <span class="meta">${T.in(between(MOCK.TODAY, a.next.on))}</span> ${lateTag(a)}</div>` : quiet(a) ? `<div class="cl">${sinceText(a)}</div>` : '';
  return `<li class="rc"><div class="rc-f">${fig}</div>
    <div class="rc-b"><div>${titleLink(a)} ${extTag(a)}</div><div class="meta">${esc(a.company)}${a.where ? ` · ${esc(a.where)}` : ''}</div>${lead}${goneLine(a)}</div>
    <div class="rc-s"><span class="stt s-${last(a).status}">${T.st[last(a).status]}</span><span class="meta">${T.since(dm(last(a).on))}</span></div>
    <button class="btn sm ghost rc-h" id="h-${a.id}" data-act="hist" data-id="${a.id}" aria-expanded="${!!open}" aria-controls="log-${a.id}">${n === 1 ? T.one : T.showHist(n)}${ic(open ? 'up' : 'down', 'i s')}</button>
    ${open ? log(a) : ''}</li>`;
}
const log = a => `<ol class="log" id="log-${a.id}" reversed>${[...a.events].reverse().map((e, i, r) => `<li class="${i === 0 ? 'cur' : ''}"><span class="ld">${dm(e.on)}</span><span class="dot" aria-hidden="true"></span><span class="lt">${t().st[e.status]}</span><span class="meta">${i === 0 ? t().ago(between(e.on, MOCK.TODAY)) : t().days(between(e.on, r[i - 1].on))}</span></li>`).join('')}</ol>`;

// ---------- D · C's leading figure and groups, A's strip always visible ----------
function rowD(a) {
  return rowC(a).replace('class="rc"', 'class="rc rd"').replace(/<div class="rc-s">[\s\S]*$/, `<div class="rd-s">${strip(a, true)}</div></li>`);
}

// ---------- page ----------
function listPage() {
  const T = t(), A = list('active'), F = list('finished'), cur = st.view === 'active' ? A : F;
  const tabs = `<div class="vtabs" role="group" aria-label="${T.views}">${[['active', A], ['finished', F]].map(([k, l]) => `<button id="v-${k}" data-act="view" data-v="${k}" aria-pressed="${st.view === k}">${T[k]} <span class="vc">${l.length}</span></button>`).join('')}</div>`;
  let body;
  if (rowV() === 'A') body = `<ul class="las">${cur.map(rowA).join('')}</ul>`;
  if (rowV() === 'B') body = tableB(cur, st.view);
  if (rowV() === 'C' || rowV() === 'D') {
    const row = rowV() === 'C' ? rowC : rowD;
    const g = (h, l) => l.length ? `<h2 class="gh">${h}</h2><ul class="lcs">${l.map(row).join('')}</ul>` : '';
    body = st.view === 'active' ? g(T.withStep, cur.filter(a => a.next)) + g(T.without, cur.filter(a => !a.next)) : `<ul class="lcs">${cur.map(row).join('')}</ul>`;
  }
  if (!st.apps.length) body = emptyAll(); else if (!cur.length) body = `<div class="es sm"><h2 class="ph2">${st.view === 'active' ? T.noActive : T.noFinished}</h2><p>${st.view === 'active' ? T.noActiveSub(F.length) : T.noFinishedSub}</p>${st.view === 'active' ? `<div class="pa"><button class="btn" data-act="page" data-v="queue">${T.goQueue}</button></div>` : ''}</div>`;
  return `<div class="head"><h1 id="lh1" tabindex="-1">${T.applications}</h1><div class="hacts"><button class="btn" data-act="add" id="add">${ic('plus', 'i s')}${T.addHand}</button></div></div>${capLine()}
    <div class="vbar">${st.apps.length ? tabs : ''}<p class="scope">${!st.apps.length ? '' : st.view === 'active' ? T.hintA : T.hintF}<span class="demo">${T.demo}</span></p></div>${body}`;
}

const capLine = () => st.capped ? `<p class="capmsg" role="alert">${ic('info', 'i s')}<span>${t().cap}</span></p>` : '';
function emptyAll() {
  const T = t(), q1 = st.saved.some(x => !x.closed), ex = `<div class="exs" aria-hidden="true"><ol class="strip"><li><span class="dot"></span><span class="sl">${T.st.applied}</span><span class="sd">${dm('2026-12-08')}</span></li><li><span class="dot"></span><span class="sl">${T.st.interviewing}</span><span class="sd">${dm('2026-12-18')}</span></li><li class="cur"><span class="dot"></span><span class="sl">${T.st.offer}</span><span class="sd">${dm('2026-12-24')}</span></li></ol><span class="exl">${T.example}</span></div>`;
  return `<div class="es"><h2 class="ph2">${T.noApps}</h2><p>${T.noAppsSub}</p>${st.step === 8 && st.v === 'B' ? ex : ''}<ul>${T.noAppsList.map(x => `<li>${x}</li>`).join('')}</ul><div class="pa"><button class="btn ink" data-act="page" data-v="${q1 ? 'queue' : 'search'}">${q1 ? T.goQueue : T.goSearch}</button><button class="btn" data-act="add" id="add2">${T.addHand}</button></div></div>`;
}

// ---------- an application, in parts ----------
const isPlane = () => st.step === 2 && st.v === 'B';
const NEXT = { applied: ['interviewing', 'rejected', 'offer', 'withdrawn'], interviewing: ['offer', 'rejected', 'withdrawn', 'applied'], offer: ['withdrawn', 'interviewing', 'rejected', 'applied'], rejected: ['interviewing', 'offer', 'applied', 'withdrawn'], withdrawn: ['interviewing', 'offer', 'applied', 'rejected'] };
const pMove = a => { const [f, ...r] = NEXT[last(a).status]; return `<div class="mv"><h3 id="mv-h">${t().what}</h3><div class="mvb" role="group" aria-labelledby="mv-h"><button class="btn" id="mv-${f}" data-act="move" data-v="${f}">${t().st[f]}</button>${r.map(s => `<button class="btn ghost" id="mv-${s}" data-act="move" data-v="${s}">${t().st[s]}</button>`).join('')}</div></div>`; };
const nsV = () => st.step === 6 ? st.v : 'C';
const nsFields = (a, first) => `<div class="nsf"><div class="fld"><div class="fl"><label for="ns-on">${t().nsDate}</label></div><input type="date" id="ns-on" ${first} value="${a.next ? a.next.on : ''}"></div><div class="fld nsl"><div class="fl"><label for="ns-label">${t().nsLabel} <span class="opt">${t().optional}</span></label></div><input id="ns-label" maxlength="80" placeholder="${t().nsPh}" value="${a.next ? esc(loc(a.next.label)) : ''}"></div></div><p class="derr" id="derr" role="alert"></p>`;
function pNext(a) {
  const T = t(), v = nsV(); if (a.events && !isActive(a)) return '';
  const wide = v === 'C' ? 'wide' : '', acts = a.next ? `<div class="pa"><button class="btn sm" data-act="nsdone" id="ns-done">${ic('check', 'i s')}${T.done}</button><button class="btn sm ghost" data-act="nsedit" id="ns-add">${T.change}</button></div>` : `<div class="pa"><button class="btn sm" data-act="nsedit" id="ns-add">${ic('plus', 'i s')}${T.nsAdd}</button></div>`;
  if (st.nsEdit) return `<section class="panel pn ${wide}"><h2 class="ph2">${T.nextStep}</h2>${nsFields(a, '')}<div class="pa"><button class="btn sm ink" data-act="nssave">${T.save2}</button><button class="btn sm ghost" data-act="nsno">${T.cancel}</button></div></section>`;
  return `<section class="panel pn ${wide}"><h2 class="ph2">${T.nextStep}</h2>${a.next ? `<div class="ns"><div class="nd">${dm(a.next.on)} ${lateTag(a)}</div><div>${esc(loc(a.next.label))}${loc(a.next.label) ? ' · ' : ''}<span class="meta">${T.in(between(MOCK.TODAY, a.next.on))}</span></div></div>` : `<p class="meta">${T.nsNone}</p>`}${acts}</section>`;
}
const pNotes = a => `<section class="panel"><h2 class="ph2 hh"><label for="notes">${t().notes}</label><span class="nst" id="nst"></span></h2><textarea id="notes" class="nta" maxlength="5000" aria-describedby="nh" data-id="${a.id}">${esc(loc(a.notes))}</textarea><p class="meta nh" id="nh">${t().notesHint}</p></section>`;
const pCv = a => `<section class="panel"><h2 class="ph2">${t().cvSent}</h2>${a.snap ? `<p class="cvn"><b>${esc(a.snap.name)}</b> <span class="ltag">${a.snap.lang.toUpperCase()}</span></p><p class="meta">${t().rec(dm(a.rec))}</p><div class="pa"><a class="btn sm" href="#" data-act="noop">${ic('eye', 'i s')}${t().viewCv}</a><button class="btn sm ghost" data-act="changecv" id="changecv">${t().change}</button></div>` : `<p class="meta">${t().noCv}</p><button class="btn sm" data-act="changecv" id="changecv">${t().addCv}</button>`}</section>`;
const pJob = a => `<section class="panel"><h2 class="ph2">${t().theJob}</h2>${a.closed ? `<p class="gone"><b>${esc(t().gone(dm(a.closed)))}</b>${isActive(a) ? `<br>${t().goneWhy}` : ''}</p>` : ''}${a.ext ? `<p class="meta">${t().extWhy}</p>` : `<p class="meta">${esc(a.where)} · ${t().via(a.src)}</p><p><b>${a.match}%</b> <span class="meta">${t().matchWith} ${CVN}</span></p>${a.purged ? `<p class="meta">${t().textGone}</p>` : `<details class="ptx"><summary>${t().readPosting}</summary><p>${t().postingText}</p></details>`}`}<div class="pa">${!a.ext && !a.closed ? `<a class="btn sm" href="#" data-act="noop">${t().seeJob}</a>` : a.ext ? `<button class="btn sm" data-act="editext" id="editext">${t().editDetails}</button>` : ''}${(a.url || !a.ext) && !a.closed ? `<a class="btn sm ghost" href="#" data-act="noop">${t().openPosting}${ic('ext', 'i s')}</a>` : ''}</div></section>`;
const pDel = a => !a.events ? '' : `<button class="btn sm ghost del" data-act="del" id="del">${ic('trash', 'i s')}${t().del}</button>`;
const subline = a => `<p class="meta sbl">${esc(a.company)}${a.where ? ` · ${esc(a.where)}` : ''} ${extTag(a)}${a.events ? ` <span class="dotsep">·</span> ${sinceText(a)}` : ''}</p>`;
// ---------- history on the application's page ----------
const histV = () => st.step === 5 ? st.v : 'B';
const bounds = (a, i) => ({ min: i ? a.events[i - 1].on : '', max: a.events[i + 1] ? a.events[i + 1].on : MOCK.TODAY });
const dayField = (a, i, id) => { const b = bounds(a, i); return `<input type="date" id="${id}" value="${a.events[i].on}" min="${b.min}" max="${b.max}" data-i="${i}" aria-label="${t().dayOf(t().st[a.events[i].status])}">`; };
const rmBtn = a => a.events.length === 1 ? `<button class="btn sm ghost" id="rmlast" data-act="unsent">${ic('undo', 'i s')}${t().notSent}</button>` : `<button class="btn sm ghost" id="rmlast" data-act="rmlast">${ic('x', 'i s')}${t().removeLast(t().st[last(a).status])}</button>`;
function pHist(a) {
  const T = t(), v = histV();
  if (!a.events) return `<section class="panel hp"><h2 class="ph2">${T.history}</h2><p>${T.inQueue}</p><div class="pa"><button class="btn" data-act="mark" data-id="${a.id}" id="mk-${a.id}">${T.mark}</button></div></section>`;
  const n = a.events.length;
  if (v === 'A') return `<section class="panel hp"><h2 class="ph2">${T.history}</h2><ol class="strip ed" aria-label="${T.history}">${a.events.map((e, i) => `<li class="${i === n - 1 ? 'cur' : ''} s-${e.status}"><span class="dot" aria-hidden="true"></span><span class="sl">${T.st[e.status]}</span>${st.edit === i ? `<span class="dpop">${dayField(a, i, 'day-' + i)}<button class="btn sm ink" data-act="dayok" data-i="${i}">${T.saveDay}</button><button class="btn sm ghost" data-act="dayno" data-i="${i}">${T.cancel}</button><span class="derr" id="derr" role="alert"></span></span>` : `<button class="sdb" id="sd-${i}" data-act="day" data-i="${i}" aria-label="${T.changeDay(T.st[e.status], dm(e.on))}">${dm(e.on)}${ic('pen', 'i s')}</button>`}</li>`).join('')}</ol><div class="rm">${rmBtn(a)}</div>${pMove(a)}</section>`;
  if (v === 'B') return `<section class="panel hp"><h2 class="ph2 hh">${T.history}<button class="btn sm ghost" data-act="histdlg" id="histdlg">${ic('pen', 'i s')}${T.editHist}</button></h2>${strip(a, false)}${pMove(a)}</section>`;
  return `<section class="panel hp"><h2 class="ph2">${T.history}</h2>${pMove(a)}<ol class="log elog" reversed>${[...a.events].reverse().map((e, r) => { const i = n - 1 - r; return `<li class="${r === 0 ? 'cur' : ''}"><span class="dot" aria-hidden="true"></span><span class="lt">${T.st[e.status]}</span>${dayField(a, i, 'log-' + i).replace('type="date"', 'type="date" data-live="1"')}${r === 0 ? rmBtn(a) : '<span></span>'}</li>`; }).join('')}</ol></section>`;
}

function appPage(a) {
  return `<a class="lnk back" href="#" data-act="closeapp" id="back">${ic('back', 'i s')}${a.events ? t().all : t().applyNext}</a>
    <div class="head ah"><h1 tabindex="-1" id="ah">${esc(a.title)}</h1></div>${subline(a)}
    ${nsV() === 'C' ? pNext(a) : ''}${pHist(a)}
    <div class="ag"><div class="agl">${pNotes(a)}${pJob(a)}</div><div class="agr">${nsV() === 'C' ? '' : pNext(a)}${a.events ? pCv(a) : ''}${pDel(a)}</div></div>`;
}
function appPlane(a) {
  return `<aside class="plane" aria-labelledby="ah"><button class="lnk back pclose" data-act="closeapp" id="back">${ic('back', 'i s')}${t().all}</button>
    <h2 class="pt" id="ah" tabindex="-1">${esc(a.title)}</h2>${subline(a)}${pNext(a)}
    <section class="panel"><h2 class="ph2">${t().history}</h2>${log(a)}${pMove(a)}</section>${pNotes(a)}${pCv(a)}${pJob(a)}${pDel(a)}</aside>`;
}
// ---------- Search stand-in: a table and the detail panel ----------
const jobOf = id => ({ ...(MOCK.JOBS.find(j => j.id === id) || {}), ...(byId(id) || st.saved.find(x => x.id === id) || {}) });
const inQueue = id => st.saved.filter(x => !x.closed).findIndex(x => x.id === id) + 1;
const MON = iso => fmt(iso, { month: 'short' }).replace('.', '').toUpperCase();
function postmark(iso, n, size) { // from ../15-visual-design-system: saved jobs only
  const r = size / 2, big = size > 50, w = big ? size + 72 : size, d = `${fmt(iso, { day: 'numeric' })} ${MON(iso)}`;
  return `<span class="pm" role="img" aria-label="${t().st.saved} ${d}, #${n}"><svg width="${w}" height="${size}" viewBox="0 0 ${w} ${size}" style="transform:rotate(-12deg)"><circle class="ring" cx="${r}" cy="${r}" r="${r - 1.5}" stroke-width="1.6"/>${big ? `<circle class="ring" cx="${r}" cy="${r}" r="${r - 7}" stroke-width="1"/><text x="${r}" y="${r - 9}" text-anchor="middle" font-size="10">${t().st.saved.toUpperCase()}</text><text x="${r}" y="${r + 5}" text-anchor="middle" font-size="13">${d}</text><text x="${r}" y="${r + 19}" text-anchor="middle" font-size="10">N° ${n}</text>${[0, 1, 2].map(i => `<path class="ring" stroke-width="1.6" d="M${size + 4} ${r - 10 + i * 10} q8 -5 16 0 t16 0 t16 0 t16 0"/>`).join('')}` : `<text x="${r}" y="${r + 5}" text-anchor="middle" font-size="15">${n}</text>`}</svg></span>`;
}
const markV = () => st.step === 3 ? st.v : 'A';
function sentMark(a, big) {
  const e = last(a), fin = !isActive(a), T = t();
  if (markV() === 'A') return big ? strip(a, false, true) : `<span class="ls ${fin ? 'fin' : ''}"><span class="dot" aria-hidden="true"></span><b>${T.st[e.status]}</b><span class="meta">${dm(e.on)}</span></span>`;
  if (markV() === 'B') return `<span class="pl ${big ? 'big' : ''} ${fin ? 'fin' : ''}"><span class="pl-s">${T.st[e.status]}</span><span class="pl-d">${fmt(e.on, { day: 'numeric' })} ${MON(e.on)}</span></span>`;
  return `<span class="wo"><b>${T.st[e.status]}</b> <span class="meta">${big ? T.since(dm(e.on)) : dm(e.on)}</span></span>`;
}
const chip = ([l, imp, has], pref) => `<span class="c ${has ? 'ok' : imp === 'req' ? 'gap' : ''} ${imp !== 'req' ? 'opt' : ''}">${has ? ic('check', 'i s') : imp === 'req' ? ic('x', 'i s') : ''}${l}${pref && imp !== 'req' ? ` <span class="imp">${t().pref}</span>` : ''}<span class="sr">, ${has ? t().onCv : imp === 'req' ? t().missReq : t().missPref}</span></span>`;
const meter = j => { const r = j.skills.filter(k => k[1] === 'req'); return `<span class="meter" aria-hidden="true">${r.map((k, i) => `<i class="${i < r.filter(x => x[2]).length ? 'f' : ''}"></i>`).join('')}</span>`; };
function searchPage() {
  const T = t(), row = ({ id }) => { const j = jobOf(id), a = byId(id), n = inQueue(id), on = st.sel === id; return `<tr data-act="pick" data-id="${id}" id="j-${id}" tabindex="${on ? 0 : -1}" aria-selected="${on}"><td><div class="t">${esc(j.title)}${j.days === 0 ? `<span class="newb">${T.newb}</span>` : ''}</div><div class="meta">${esc(j.company)} · ${esc(j.where)}</div><div class="chips">${j.skills.map(k => chip(k)).join('')}</div>${a || n ? `<div class="phmark">${a ? sentMark(a) : `<span class="wo"><b>${T.st.saved}</b> <span class="meta">#${n}</span></span>`}</div>` : ''}</td><td class="r c-sal">${j.sal || `<span class="meta">${T.noSal}</span>`}</td><td class="c-m nowrap">${meter(j)}<b>${j.match}%</b></td><td class="r meta nowrap c-post">${T.days(j.days)}</td><td class="c-mark">${a ? sentMark(a) : n ? postmark(st.saved.find(x => x.id === id).on, n, 38) : ''}</td></tr>`; };
  return `<div class="head"><h1>${T.search}</h1></div><p class="scope">${T.nJobs(MOCK.JOBS.length)}<span class="demo">${T.demo}</span></p>
    <table class="jt"><thead><tr><th scope="col">${T.cJob}</th><th scope="col" class="r c-sal">${T.cSal}</th><th scope="col">${T.cMatch}</th><th scope="col" class="r c-post">${T.cPost}</th><th scope="col" class="c-mark">${T.cMark}</th></tr></thead><tbody>${MOCK.JOBS.map(row).join('')}</tbody></table>`;
}
function jobPanel() {
  const T = t(), j = jobOf(st.sel), a = byId(st.sel), n = inQueue(st.sel), req = j.skills.filter(k => k[1] === 'req'), oth = j.skills.filter(k => k[1] !== 'req'), v = markV();
  const side = a ? (v === 'B' ? sentMark(a, true) : '') : n ? postmark(st.saved.find(x => x.id === st.sel).on, n, 72) : '';
  return `<aside class="plane jp ${st.sheet ? 'open' : ''}" aria-labelledby="jt"><button class="lnk back pclose" data-act="closejob">${ic('back', 'i s')}${T.results}</button><h2 class="pt" id="jt">${esc(j.title)}</h2><p class="meta">${esc(j.company)} · ${esc(j.where)}<br>${j.sal || T.noSal} · ${T.ago(j.days)} · ${T.via(j.src)}</p>
    <div class="score"><div><div class="big">${j.match}<small>%</small></div><div class="meta">${T.matchWith} ${CVN}</div><div class="mline">${meter(j)}${T.reqOf(req.filter(k => k[2]).length, req.length)}</div></div>${side}</div>
    ${a && v === 'A' ? `<div class="jstrip">${sentMark(a, true)}</div>` : a && v === 'C' ? `<p class="jstrip">${sentMark(a, true)}</p>` : ''}
    <div class="acts">${a ? `<a class="btn" href="#" data-act="toapp" data-id="${a.id}" id="toapp">${ic('mail', 'i')}${T.viewApp}</a>` : n ? `<button class="btn" data-act="noop">${T.savedN(n)}</button>` : `<button class="btn next" data-act="noop">${T.save}</button>`}<a class="btn" href="#" data-act="noop">${T.openPosting}${ic('ext', 'i s')}</a>${a ? '' : `<button class="btn" data-act="mark" data-id="${st.sel}" id="mk-${st.sel}">${T.mark}</button>`}</div>
    <h3>${T.reqS} · ${req.filter(k => k[2]).length}/${req.length}</h3><div class="skl">${req.map(k => chip(k)).join('')}</div><h3>${T.othS}</h3><div class="skl">${oth.map(k => chip(k, true)).join('')}</div></aside>`;
}

// ---------- Apply next ----------
function queuePage() {
  const T = t(), Q = st.saved.filter(x => !x.closed), G = st.saved.filter(x => x.closed), menu = queueMenu();
  const nm = j => `${esc(j.title)}, ${esc(j.company)}`;
  const mk = j => `<button class="btn sm" data-act="mark" data-id="${j.id}" id="mk-${j.id}" aria-label="${T.mark}: ${nm(j)}">${T.mark}</button>`;
  const rm = (j, c = 'btn sm ghost') => `<button class="${c}" data-act="unsave" data-id="${j.id}" id="rm-${j.id}" aria-label="${T.remove}: ${nm(j)}">${T.remove}</button>`;
  const open = (j, c = 'btn sm ghost') => (j.url || !j.ext) && !j.closed ? `<a class="${c}" href="#" data-act="noop" aria-label="${T.openPosting}: ${nm(j)}">${T.openPosting}${ic('ext', 'i s')}</a>` : '';
  const edit = (j, c = 'btn sm ghost') => j.ext ? `<button class="${c}" data-act="editext" data-id="${j.id}" id="ed-${j.id}" aria-label="${T.editDetails}: ${nm(j)}">${T.editDetails}</button>` : '';
  const nts = (x, c = 'btn sm ghost') => loc(x.notes) || x.next ? `<button class="${c}" data-act="toapp" data-id="${x.id}" aria-label="${T.openNotes}: ${nm(jobOf(x.id))}">${T.openNotes}</button>` : '';
  const acts = j => menu ? '' : `<div class="qa">${mk(j)}${open(j)}${edit(j)}${rm(j)}</div>`;
  const right = j => menu ? `<span class="qx">${mk(j)}<span class="mw"><button class="ib" id="mn-${j.id}" data-act="menu" data-id="${j.id}" aria-expanded="${st.menu === j.id}" aria-label="${T.moreFor}: ${nm(j)}">${ic('more', 'i s')}</button>${st.menu === j.id ? `<div class="mnu">${open(j, 'mi')}${nts(j, 'mi')}${edit(j, 'mi')}${rm(j, 'mi')}</div>` : ''}</span></span>` : '';
  const row = (x, i) => { const j = jobOf(x.id), r = j.skills ? j.skills.filter(k => k[1] === 'req') : null, rq = j.req || (r ? [r.filter(k => k[2]).length, r.length] : null); return `<li class="qi ${i === 0 ? 'qh' : ''} ${menu ? 'qmenu' : ''}" id="q-${x.id}" tabindex="-1"><span class="n" aria-hidden="true">${i + 1}</span><div class="qb"><div class="t">${esc(j.title)}${i === 0 ? `<span class="nextt">${T.nextTag}</span>` : ''} ${extTag(j)}</div><div class="meta">${esc(j.company)}${j.where ? ` · ${esc(j.where)}` : ''}${rq ? ` · ${T.reqOf(...rq)}` : ''}</div>${acts(j)}</div>
    <span class="qm">${rq ? `<span class="meter" aria-hidden="true">${Array.from({ length: rq[1] }, (_, k) => `<i class="${k < rq[0] ? 'f' : ''}"></i>`).join('')}</span><b>${j.match}%</b>` : `<span class="meta">—<span class="sr"> ${T.noMatch}</span></span>`}</span><span class="qp">${postmark(x.on, i + 1, 64)}</span>${right(j)}
    <span class="ord"><button class="arr" data-act="up" data-id="${x.id}" id="up-${x.id}" aria-label="${T.up}: ${esc(j.title)}" ${i === 0 ? 'disabled' : ''}>${ic('up', 'i s')}</button><button class="arr" data-act="down" data-id="${x.id}" id="dn-${x.id}" aria-label="${T.down}: ${esc(j.title)}" ${i === Q.length - 1 ? 'disabled' : ''}>${ic('down', 'i s')}</button></span></li>`; };
  const gone = G.map(x => { const j = jobOf(x.id); return `<li class="qg" id="q-${x.id}" tabindex="-1"><div><div class="t">${esc(j.title)}</div><div class="meta">${esc(j.company)}${j.where ? ` · ${esc(j.where)}` : ''} · ${T.gone(dm(x.closed))}</div></div><div class="qa">${mk(j)}${nts(j)}${rm(j)}</div></li>`; }).join('');
  return `<div class="head"><h1 id="qh1" tabindex="-1">${T.applyNext}</h1><div class="hacts"><button class="btn" data-act="add" id="add">${ic('plus', 'i s')}${T.addHand}</button>${Q.length > 1 ? `<button class="btn" data-act="resort" id="resort">${ic('sort')}${T.resort}</button>` : ''}</div></div>${capLine()}<p class="scope">${T.qHint}<span class="demo">${T.demo}</span></p>
    ${Q.length ? `<ol class="queue">${Q.map(row).join('')}</ol>` : `<div class="es sm"><h2 class="ph2">${T.qEmpty}</h2><p>${T.qEmptySub}</p></div>`}
    ${G.length ? `<section class="gsec" aria-labelledby="gh"><h2 class="gh" id="gh">${T.goneH} <span class="vc">${G.length}</span></h2><p class="scope">${T.goneSub}</p><ul class="queue">${gone}</ul></section>` : ''}`;
}

// ---------- dialogs ----------
const reason = (c, id) => c.repair ? t().rRepair : c.tailoredFor === id ? t().rTailored : c.active ? t().rActive : '';
const proposals = id => [MOCK.CVS.findIndex(c => c.tailoredFor === id && !c.repair), MOCK.CVS.findIndex(c => c.active)].filter(i => i >= 0);
const why = (v, id) => { const r = v !== 'none' && MOCK.CVS[+v] ? reason(MOCK.CVS[+v], id) : ''; return r ? r + '. ' : ''; };
function cvChoice(id, cur) {
  const T = t(), prop = proposals(id), rest = MOCK.CVS.map((_, i) => i).filter(i => !prop.includes(i)), sel = cur;
  const opt = i => { const c = MOCK.CVS[i], r = reason(c, id); return `<option value="${i}" ${String(sel) === String(i) ? 'selected' : ''} ${c.repair ? 'disabled' : ''}>${esc(c.name)}${c.repair ? ` (${r})` : ''}</option>`; };
  if (!(st.step === 4 && st.v === 'B')) return `<div class="fld"><div class="fl"><label for="ms-cv">${T.cvSent}</label></div><select id="ms-cv" data-first><optgroup label="${T.suggested}">${prop.map(opt).join('')}</optgroup><optgroup label="${T.otherCvs}">${rest.map(opt).join('')}</optgroup><option value="none" ${sel === 'none' ? 'selected' : ''}>${T.noCv}</option></select><p class="help"><b id="ms-why">${why(sel, id)}</b>${T.frozen}</p></div>`;
  const other = rest.includes(+sel) && sel !== 'none';
  return `<fieldset class="fld cvr"><legend class="flbl">${T.cvSent}</legend>${prop.map(i => `<label><input type="radio" name="cv" value="${i}" ${String(sel) === String(i) ? 'checked data-first' : ''}><span><b>${esc(MOCK.CVS[i].name)}</b><span class="meta">${reason(MOCK.CVS[i], id)}</span></span></label>`).join('')}<label><input type="radio" name="cv" value="other" id="cv-o" ${other ? 'checked data-first' : ''}><span><b>${T.another}</b></span></label><select id="ms-cv" aria-label="${T.another}" ${other ? '' : 'hidden'}>${rest.map(opt).join('')}</select><label><input type="radio" name="cv" value="none" ${sel === 'none' ? 'checked data-first' : ''}><span><b>${T.noCv}</b></span></label><p class="help">${T.frozen}</p></fieldset>`;
}
function dialog() {
  const d = st.dlg; if (!d) return '';
  const T = t(), j = jobOf(d.id || ''), who = `<p class="meta">${esc(j.title)} · ${esc(j.company)}</p>`;
  const box = (title, body, ok, okAct, role = 'dialog') => `<div class="scrim on"></div><div class="dlg" role="${role}" aria-modal="true" aria-labelledby="dlg-h"><h2 id="dlg-h">${title}</h2>${body}<div class="dacts"><button class="btn" data-act="dlgno">${T.cancel}</button><button class="btn ink" data-act="${okAct}">${ok}</button></div></div>`;
  if (d.type === 'mark') return box(T.mark, `${who}${cvChoice(d.id, proposals(d.id)[0] ?? 'none')}<div class="fld dfd"><div class="fl"><label for="ms-on">${T.dateSent}</label></div><input type="date" id="ms-on" value="${MOCK.TODAY}" max="${MOCK.TODAY}"><p class="derr" id="derr" role="alert"></p></div>`, T.mark, 'domark');
  if (d.type === 'cv') { const a = byId(d.id), i = a.snap ? MOCK.CVS.findIndex(c => c.name === a.snap.name) : proposals(d.id)[0]; return box(a.snap ? T.changeCv : T.addCv, `${who}${cvChoice(d.id, i)}<p class="help">${T.changeCvHelp}</p>`, T.save2, 'docv'); }
  if (d.type === 'hist') { const n = d.draft.length, L = d.draft[n - 1], sole = byId(d.id).events.length === 1; return box(T.editHist, `${who}<ol class="hd">${d.draft.map((e, i) => `<li><label for="hd-${i}">${T.st[e.status]}</label><input type="date" id="hd-${i}" value="${e.on}" max="${MOCK.TODAY}" ${i ? '' : 'data-first'}></li>`).join('')}</ol><p class="derr" id="derr" role="alert"></p>${sole ? `<button class="btn sm ghost" id="rmlast" data-act="unsent">${ic('undo', 'i s')}${T.notSent}</button>` : n > 1 ? `<button class="btn sm ghost" id="rmlast" data-act="hdrm">${ic('x', 'i s')}${T.removeLast(T.st[L.status])}</button>` : ''}${d.cut ? `<p class="help">${T.willRemove(d.cut)}</p>` : ''}`, T.save2, 'dohist'); }
  if (d.type === 'next') return box(T.nextStep, `${who}${nsFields(st.apps.find(a => a.id === d.id) || st.saved.find(a => a.id === d.id), 'data-first')}`, T.save2, 'nssave');
  if (d.type === 'unsave') return box(T.removeQ, `${who}<p>${T.removeBody}</p>`, T.remove, 'dounsave', 'alertdialog').replace('data-act="dlgno"', 'data-act="dlgno" data-first');
  if (d.type === 'del') return box(T.delQ, `${who}<p>${byId(d.id).snap ? T.delBody : T.delBodyNoCv}</p>`, T.del, 'dodel', 'alertdialog').replace('data-act="dlgno"', 'data-act="dlgno" data-first');
  if (d.type === 'add' || d.type === 'ext') { const x = d.type === 'ext' ? byId(d.id) || st.saved.find(a => a.id === d.id) : {}, sent = d.type === 'add' && d.sent, F = (id, l, v, o = '') => `<div class="fld"><div class="fl"><label for="${id}">${l}</label></div><input id="${id}" value="${esc(v || '')}" maxlength="200" ${o}><p class="derr" id="${id}-e"></p></div>`;
    return box(d.type === 'ext' ? T.editDetails : T.addHand, `<p class="meta">${d.type === 'ext' ? T.extHelp : sent ? T.addSentHelp : T.addSavedHelp}</p>${F('x-title', T.xTitle, x.title, 'data-first required')}${F('x-company', T.xCompany, x.company, 'required')}${F('x-url', `${T.xUrl} <span class="opt">${T.optional}</span>`, x.url, 'inputmode="url" placeholder="https://"')}${sent ? `${cvChoice('new', proposals('new')[0] ?? 'none')}<div class="fld dfd"><div class="fl"><label for="ms-on">${T.dateSent}</label></div><input type="date" id="ms-on" value="${MOCK.TODAY}" max="${MOCK.TODAY}"><p class="derr" id="derr"></p></div>` : ''}`, d.type === 'ext' ? T.save2 : sent ? T.addSentGo : T.save, d.type === 'ext' ? 'doext' : 'doadd'); }
  return '';
}
function unsave(id, asked) { const L = st.saved.filter(x => !x.closed), i = L.findIndex(x => x.id === id), nx = i >= 0 ? L[i + 1] || L[i - 1] : null, was = snap(queueMenu() && i >= 0 ? '#mn-' + id : '#rm-' + id); st.saved = st.saved.filter(x => x.id !== id); st.dlg = null; st.focus = nx ? '#q-' + nx.id : '#qh1'; say(t().removedToast, asked ? null : was); }
const queueMenu = () => !(st.step === 7 && st.v === 'A');
const readCv = () => { const r = document.querySelector('.dlg input[name=cv]:checked'), v = r && r.value !== 'other' ? r.value : document.getElementById('ms-cv').value; return v === 'none' ? null : { name: MOCK.CVS[+v].name, lang: MOCK.CVS[+v].lang }; };
const dayErr = (v, b) => !v ? t().eNoDay : v > MOCK.TODAY ? t().eFuture : b.min && v < b.min ? t().eBefore(dm(b.min)) : v > b.max ? t().eAfter(dm(b.max)) : '';
const showErr = (el, msg) => { document.getElementById('derr').textContent = msg; el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', 'derr'); el.focus(); };
function markSent(id, snapCv, on) {
  const i = st.saved.findIndex(x => x.id === id), x = i >= 0 ? st.saved.splice(i, 1)[0] : null, j = jobOf(id);
  st.apps.push({ ...j, ...x, notes: x?.notes || '', savedAt: x ? i : null, savedOn: x?.on, events: [{ id: 'e0', status: 'applied', on }], snap: snapCv, rec: MOCK.TODAY });
}
function undoSent(id) {
  const k = st.apps.findIndex(a => a.id === id), a = st.apps.splice(k, 1)[0], { events, snap: _, rec, ...x } = a;
  st.saved.splice(a.savedAt ?? st.saved.length, 0, { ...x, on: a.savedOn || events[0].on });
}

const toast = () => st.toast ? `<div class="toast">${esc(st.toast.msg)}${st.toast.undo ? `<button class="lnk" data-act="undo" id="undo">${t().undo}</button>` : ''}<button class="ib" data-act="closetoast" aria-label="${t().dismiss}">${ic('x', 'i s')}</button></div>` : '';
const snap = back => ({ apps: MOCK.clone(st.apps), saved: MOCK.clone(st.saved), back });
const say = (msg, undo) => { st.toast = { msg, undo }; document.getElementById('live').textContent = msg; };

// ---------- render ----------
function render() {
  const f = st.focus || (document.activeElement && document.activeElement.id ? '#' + document.activeElement.id : null); st.focus = null;
  document.documentElement.lang = st.lang; document.documentElement.dataset.theme = st.theme;
  const a = st.step > 1 && st.app ? byId(st.app) || st.saved.find(x => x.id === st.app) : null, plane = a && isPlane();
  const y = document.getElementById('main')?.scrollTop;
  const pg = pageNow(), search = pg === 'search', app = pg === 'apps' && a;
  const main = search ? searchPage() : pg === 'queue' ? queuePage() : app && !plane ? appPage(a) : listPage();
  const side = search ? `<div class="pscrim ${st.sheet ? '' : 'off'}" data-act="closejob"></div>${jobPanel()}` : app && plane ? `<div class="pscrim" data-act="closeapp"></div>${appPlane(a)}` : '';
  document.getElementById('app').innerHTML = `${topbar()}<div class="app ${side ? 'withplane' : ''}">${rail()}<main class="main ${app && !plane ? 'apg' : ''}" id="main">${main}</main>${side}</div>${tabbar()}${dialog()}${toast()}`;
  if (y) document.getElementById('main').scrollTop = y;
  document.querySelectorAll('.topbar,.app,.tabbar').forEach(x => x.inert = !!st.dlg);
  if (!st.dlg && st.sheet && innerWidth < 1024) document.querySelectorAll('.topbar,.rail,.main,.tabbar').forEach(x => x.inert = true); // the sheet is modal
  if (f) document.querySelector(f)?.focus({ preventScroll: !st.dlg });
  switcher();
}
function syncUrl() { const u = new URL(location); u.search = ''; Object.entries({ step: st.step, v: st.v, ...(st.mock !== 'full' ? { mock: st.mock } : {}), ...(st.page ? { page: st.page } : {}), ...(st.app ? { app: st.app } : {}), view: st.view, lang: st.lang, theme: st.theme }).forEach(([k, v]) => u.searchParams.set(k, v)); try { history.replaceState(null, '', u); } catch {} }
function switcher() {
  const V = STEPS[st.step].v, i = V.findIndex(x => x[0] === st.v);
  document.getElementById('proto').innerHTML = `<button data-sw="-1" aria-label="Previous variant">◀</button><span class="lbl">${V[i][0]} · ${V[i][1]}</span><button data-sw="1" aria-label="Next variant">▶</button><select data-pr="step" aria-label="Step">${Object.entries(STEPS).map(([k, s]) => `<option value="${k}" ${+k === st.step ? 'selected' : ''}>${k} ${s.name}</option>`).join('')}</select><select data-pr="mock" aria-label="Situation">${[['full', 'full data'], ['none', 'no applications'], ['nothing', 'nothing saved either'], ['finished', 'only finished'], ['active', 'none finished'], ['cap', 'at the cap']].map(([k, l]) => `<option value="${k}" ${st.mock === k ? 'selected' : ''}>${l}</option>`).join('')}</select><button data-pr="theme" aria-label="Toggle theme">${st.theme === 'dark' ? '☾' : '☀'}</button>`;
}
const shift = d => { const V = STEPS[st.step].v, i = V.findIndex(x => x[0] === st.v); st.v = V[(i + d + V.length) % V.length][0]; syncUrl(); render(); };
document.addEventListener('click', e => {
  const sw = e.target.closest('[data-sw]'); if (sw) return shift(+sw.dataset.sw);
  if (e.target.closest('[data-pr=theme]')) { st.theme = st.theme === 'dark' ? 'light' : 'dark'; syncUrl(); return render(); }
  const el = e.target.closest('[data-act]'); if (!el) { if (st.menu && !e.target.closest('.mnu')) { st.menu = null; render(); } return; }
  if (el.tagName === 'A') e.preventDefault();
  const v = el.dataset.v, id = el.dataset.id;
  switch (el.dataset.act) {
    case 'lang': st.lang = v; break;
    case 'view': st.view = v; break;
    case 'openapp': st.edit = null; st.nsEdit = false; if (st.step === 1) return; st.app = id; st.toast = null; st.focus = '#ah'; if (!isPlane()) document.getElementById('main').scrollTop = 0; break;
    case 'page': st.edit = null; st.nsEdit = false; st.menu = null; st.capped = false; if (v === 'x') return; st.page = v; st.app = null; st.toast = null; st.sheet = false; break;
    case 'pick': st.sel = id; st.sheet = innerWidth < 1024; st.focus = st.sheet ? '.pclose' : '#j-' + id; break;
    case 'closejob': st.sheet = false; st.focus = '#j-' + st.sel; break;
    case 'toapp': st.page = 'apps'; st.app = id; st.sheet = false; st.focus = '#ah'; break;
    case 'closeapp': { const sent = byId(st.app); st.focus = sent ? '#a-' + st.app : '#q-' + st.app; if (!sent) st.page = 'queue'; st.app = null; } break;
    case 'move': { const a = byId(st.app), was = snap(); a.events.push({ id: 'e' + a.events.length, status: v, on: MOCK.TODAY }); if (!isActive(a)) a.next = null; say(t().moved(t().st[v]), was); st.focus = '#mv-' + NEXT[v][0]; break; }
    case 'nsdone': { const a = byId(st.app), was = snap(); a.next = null; say(t().nsCleared, was); st.focus = '#ns-add'; break; }
    case 'undo': { const u = st.toast.undo; st.apps = u.apps; st.saved = u.saved; st.toast = null; st.focus = u.back || '#ah'; say(t().undone); break; }
    case 'mark': st.dlg = { type: 'mark', id, back: '#' + el.id }; st.toast = null; st.focus = '.dlg [data-first]'; break;
    case 'changecv': st.dlg = { type: 'cv', id: st.app, back: '#changecv' }; st.focus = '.dlg [data-first]'; break;
    case 'histdlg': st.dlg = { type: 'hist', id: st.app, back: '#histdlg', draft: MOCK.clone(byId(st.app).events), cut: 0 }; st.focus = '.dlg [data-first]'; break;
    case 'dlgno': st.focus = st.dlg.back; st.dlg = null; break;
    case 'domark': {
      const on = document.getElementById('ms-on'), err = dayErr(on.value, { max: MOCK.TODAY }); if (err) return showErr(on, err);
      const d = st.dlg, was = snap(d.back), Q = st.saved.filter(x => !x.closed), i = Q.findIndex(x => x.id === d.id), nx = Q[i + 1] || Q[i - 1];
      markSent(d.id, readCv(), on.value); st.dlg = null; say(t().sentToast, was);
      st.focus = pageNow() === 'queue' ? (nx ? '#q-' + nx.id : '#qh1') : pageNow() === 'search' ? '#toapp' : '#ah'; break;
    }
    case 'docv': { const a = byId(st.dlg.id), was = snap('#changecv'); a.snap = readCv(); a.rec = MOCK.TODAY; st.dlg = null; st.focus = '#changecv'; say(t().cvChanged); break; }
    case 'hdrm': { const d = st.dlg; d.draft.forEach((x, i) => x.on = document.getElementById('hd-' + i).value); d.draft.pop(); d.cut++; st.focus = d.draft.length > 1 ? '#rmlast' : '#hd-0'; break; }
    case 'dohist': {
      const a = byId(st.dlg.id), d = st.dlg, I = [...document.querySelectorAll('.hd input')], vals = I.map(x => x.value);
      for (let i = 0; i < I.length; i++) { const err = dayErr(vals[i], { min: i ? vals[i - 1] : '', max: MOCK.TODAY }); if (err) return showErr(I[i], err); }
      const was = snap('#histdlg'); a.events = d.draft.map((x, i) => ({ ...x, on: vals[i] })); st.dlg = null; st.focus = '#histdlg'; say(t().histSaved); break;
    }
    case 'nsedit': if (nsV() === 'B') { st.dlg = { type: 'next', id: st.app, back: '#ns-add' }; st.focus = '.dlg [data-first]'; } else { st.nsEdit = true; st.focus = '#ns-on'; } break;
    case 'nsno': st.nsEdit = false; st.focus = '#ns-add'; break;
    case 'nssave': { const a = byId(st.app) || st.saved.find(x => x.id === st.app), on = document.getElementById('ns-on'), label = document.getElementById('ns-label').value.trim(); if (!on.value) return showErr(on, t().eNoDay); const was = snap('#ns-add'); a.next = { on: on.value, label }; st.nsEdit = false; st.dlg = null; st.focus = '#ns-add'; say(t().nsSaved, was); break; }
    case 'menu': st.menu = st.menu === id ? null : id; st.focus = st.menu ? `#mn-${id} + .mnu .mi` : '#mn-' + id; break;
    case 'unsave': { const x = st.saved.find(y => y.id === id); st.menu = null; if (loc(x.notes) || x.next) { st.dlg = { type: 'unsave', id, back: queueMenu() && !x.closed ? '#mn-' + id : '#rm-' + id }; st.focus = '.dlg [data-first]'; break; } unsave(id); break; }
    case 'dounsave': unsave(st.dlg.id, true); break;
    case 'del': st.dlg = { type: 'del', id: st.app, back: '#del' }; st.focus = '.dlg [data-first]'; break;
    case 'dodel': st.apps = st.apps.filter(x => x.id !== st.dlg.id); st.dlg = null; st.app = null; st.focus = '#lh1'; say(t().deleted); break;
    case 'add': if (st.mock === 'cap') { st.capped = true; st.focus = '#' + el.id; break; } st.dlg = { type: 'add', sent: pageNow() === 'apps', back: '#' + el.id }; st.focus = '.dlg [data-first]'; break;
    case 'editext': st.menu = null; st.dlg = { type: 'ext', id: id || st.app, back: id ? (queueMenu() ? '#mn-' + id : '#ed-' + id) : '#editext' }; st.focus = '.dlg [data-first]'; break;
    case 'doadd': case 'doext': {
      const f = k => document.getElementById('x-' + k), bad = []; ['title', 'company', 'url'].forEach(k => { const v = f(k).value.trim(), e = k === 'url' ? (v && !/^https?:\/\/\S+\.\S+/.test(v) ? t().eUrl : '') : v ? '' : k === 'title' ? t().eTitle : t().eCompany; document.getElementById(`x-${k}-e`).textContent = e; f(k).toggleAttribute('aria-invalid', false); if (e) { f(k).setAttribute('aria-invalid', 'true'); f(k).setAttribute('aria-describedby', `x-${k}-e`); bad.push(f(k)); } });
      if (bad.length) return bad[0].focus();
      const v = { title: f('title').value.trim(), company: f('company').value.trim(), url: f('url').value.trim() }, d = st.dlg;
      if (d.type === 'ext') { Object.assign(byId(d.id) || st.saved.find(x => x.id === d.id), v); st.dlg = null; st.focus = d.back; say(t().saved3); break; }
      const nid = 'x' + Date.now(), was = snap(d.back);
      if (d.sent) { const on = document.getElementById('ms-on'), err = dayErr(on.value, { max: MOCK.TODAY }); if (err) return showErr(on, err); st.apps.push({ id: nid, ...v, ext: true, notes: '', events: [{ id: 'e0', status: 'applied', on: on.value }], snap: readCv(), rec: MOCK.TODAY }); st.view = 'active'; st.focus = '#a-' + nid; say(t().sentToast, was); }
      else { st.saved.splice(queueN(), 0, { id: nid, ...v, ext: true, on: MOCK.TODAY }); st.focus = '#q-' + nid; say(t().addedToast(queueN()), was); }
      st.dlg = null; break;
    }
    case 'resort': { const was = snap('#resort'), g = st.saved.filter(x => x.closed), l = st.saved.filter(x => !x.closed), m = x => jobOf(x.id).match ?? -1; st.saved = [...l.map((x, i) => [x, i]).sort((a, b) => m(b[0]) - m(a[0]) || a[1] - b[1]).map(x => x[0]), ...g]; say(t().resorted, was); break; }
    case 'day': st.edit = +el.dataset.i; st.focus = '#day-' + st.edit; break;
    case 'dayno': st.focus = '#sd-' + st.edit; st.edit = null; break;
    case 'dayok': { const a = byId(st.app), i = st.edit, inp = document.getElementById('day-' + i), err = dayErr(inp.value, bounds(a, i)); if (err) return showErr(inp, err); const was = snap('#sd-' + i); a.events[i].on = inp.value; st.edit = null; st.focus = '#sd-' + i; say(t().daySaved, was); break; }
    case 'rmlast': { const a = byId(st.app), was = snap('#rmlast'); a.events.pop(); st.dlg = null; st.edit = null; st.focus = '#ah'; say(t().removed(t().st[last(a).status]), was); break; }
    case 'unsent': { const was = snap('#rmlast'); undoSent(st.app); st.dlg = null; st.edit = null; st.focus = '#mk-' + st.app; say(t().backInQueue); break; }
    case 'up': case 'down': { const Q = st.saved, i = Q.findIndex(x => x.id === id), k = i + (el.dataset.act === 'up' ? -1 : 1); [Q[i], Q[k]] = [Q[k], Q[i]]; render(); const b = document.getElementById((el.dataset.act === 'up' ? 'up-' : 'dn-') + id); (b.disabled ? document.getElementById((el.dataset.act === 'up' ? 'dn-' : 'up-') + id) : b).focus(); document.getElementById('live').textContent = t().movedTo(k + 1, Q.filter(x => !x.closed).length); return; }
    case 'closetoast': st.toast = null; break;
    case 'hist': st.open[id] = !st.open[id]; break;
    default: return;
  }
  syncUrl(); render();
});
document.addEventListener('change', e => { if (e.target.dataset.pr === 'mock') { st.mock = e.target.value; applyMock(); syncUrl(); render(); } if (e.target.dataset.pr === 'step') { st.step = +e.target.value; st.v = STEPS[st.step].v[0][0]; st.page = null; st.app = { 5: 'tessera', 6: 'bright' }[st.step] || null; st.nsEdit = false; st.menu = null; syncUrl(); render(); } });
document.addEventListener('change', e => {
  if (e.target.id === 'ms-cv' && document.getElementById('ms-why')) { const n = e.target.value === 'none'; document.getElementById('ms-why').textContent = why(e.target.value, st.dlg.id); }
  if (e.target.name === 'cv') document.getElementById('ms-cv').hidden = e.target.value !== 'other';
  if (e.target.dataset.live) { const a = byId(st.app), i = +e.target.dataset.i, err = dayErr(e.target.value, bounds(a, i)); if (err) { say(err); st.focus = '#' + e.target.id; return render(); } const was = snap('#' + e.target.id); a.events[i].on = e.target.value; say(t().daySaved, was); render(); }
});
document.addEventListener('input', e => { if (e.target.id !== 'notes') return; const a = byId(e.target.dataset.id) || st.saved.find(x => x.id === e.target.dataset.id), n = e.target.value.length, S = document.getElementById('nst'), c = n >= 4000 ? `${new Intl.NumberFormat(st.lang).format(n)} / ${new Intl.NumberFormat(st.lang, { useGrouping: 'always' }).format(5000)} · ` : ''; a.notes = e.target.value; S.textContent = c + t().saving; clearTimeout(window.nt); window.nt = setTimeout(() => { const s2 = document.getElementById('nst'); if (s2) s2.textContent = c + t().savedAt('18:40'); }, 700); });
document.addEventListener('keydown', e => {
  const tr = e.target.closest('.jt tbody tr');
  if (tr) {
    const all = [...tr.parentNode.children], i = all.indexOf(tr), k = { ArrowDown: all[i + 1], ArrowUp: all[i - 1], Home: all[0], End: all[all.length - 1] }[e.key];
    if (k) { e.preventDefault(); st.sel = k.dataset.id; st.focus = '#' + k.id; return render(); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); return tr.click(); }
  }
  if (e.key === 'Escape' && st.dlg) { st.focus = st.dlg.back; st.dlg = null; return render(); }
  if (e.key === 'Escape' && st.edit != null) { st.focus = '#sd-' + st.edit; st.edit = null; return render(); }
  if (st.dlg) { if (e.key === 'Enter' && e.target.matches('.dlg input')) { e.preventDefault(); document.querySelector('.dlg .dacts .ink').click(); } return; }
  if (e.key === 'Escape' && st.menu) { st.focus = '#mn-' + st.menu; st.menu = null; return render(); }
  if (e.key === 'Escape' && st.nsEdit) { st.nsEdit = false; st.focus = '#ns-add'; return render(); }
  if (e.key === 'Escape' && st.sheet) { st.sheet = false; st.focus = '#j-' + st.sel; return render(); }
  if (e.key === 'Escape' && st.app && isPlane()) { st.focus = '#a-' + st.app; st.app = null; syncUrl(); return render(); } if (e.target.closest('input,textarea,select')) return; if (e.key === 'ArrowLeft') shift(-1); if (e.key === 'ArrowRight') shift(1); });
render();

if (q.get('do')) document.getElementById(q.get('do'))?.click(); // capture helper
