// PROTOTYPE, THROWAWAY. Issue 31, P4c: Tailor for a job (ADR 0027 feature 6). ?step=7&v=J1|J2
//   J1 All in the plane · J2 In each entry      where up to 10 suggestions across the CV are answered
// ?tl=job | dialog | cap | pick | stream | ready opens it there. Fictional jobs (cv-nocv.js) and MOCKED AI.
// Order fixed by the ADR: job panel -> copy dialog -> copy exists -> AI call. Gaps come from code, never from the AI.
const TL = {
  en: {
    hook: 'Tailor a CV for this job', edBtn: 'Tailor for a job…', dH: 'Tailor a CV for this job', dP: n => `This makes a copy of “${n}” and suggests edits on the copy. Your active CV and its matches stay as they are.`, name: 'Name of the copy', go: 'Create copy and tailor',
    capB: 'Tailor the active CV instead', capN: 'That edits your active CV, so your match on other jobs can change.', pH: 'Tailor for a job', pP: n => `Pick a saved job. The suggestions edit “${n}” itself, with no copy.`, pGo: 'Tailor this CV', jobs: 'Saved jobs',
    title: c => `Suggestions for ${c}`, load: c => `Comparing your CV with the ${c} job…`, sends: w => `Sends your jobs, projects and headline, and this job’s posting, to ${w}`, more: 'More on the way…',
    head: 'Headline', left: n => n === 1 ? '1 to review' : `${n} to review`, answered: 'Answered', gapH: 'Asked for, not on your CV', gapP: 'We don’t suggest text for these. If you do have one, add it under Skills and languages.', req: 'required', opt: 'preferred', show: 'Show on page', match: 'match', haveOf: (n, m) => `You have ${n} of ${m} required skills`, back: 'Back to the job',
  },
  it: {
    hook: 'Adatta un CV a questo annuncio', edBtn: 'Adatta a un annuncio…', dH: 'Adatta un CV a questo annuncio', dP: n => `Crea una copia di “${n}” e suggerisce modifiche sulla copia. Il CV attivo e le sue corrispondenze restano come sono.`, name: 'Nome della copia', go: 'Crea la copia e adatta',
    capB: 'Adatta invece il CV attivo', capN: 'Così modifichi il CV attivo: la corrispondenza con altri annunci può cambiare.', pH: 'Adatta a un annuncio', pP: n => `Scegli un annuncio salvato. I suggerimenti modificano direttamente “${n}”, senza crearne una copia.`, pGo: 'Adatta questo CV', jobs: 'Annunci salvati',
    title: c => `Suggerimenti per ${c}`, load: c => `Confronto tra il tuo CV e l’annuncio di ${c}…`, sends: w => `Invia esperienze, progetti, titolo e il testo dell’annuncio a ${w}`, more: 'Altri in arrivo…',
    head: 'Titolo', left: n => `${n} da rivedere`, answered: 'Completata', gapH: 'Richieste, ma non nel tuo CV', gapP: 'Per queste non suggeriamo testo. Se ne hai una, aggiungila in Competenze e lingue.', req: 'obbligatoria', opt: 'preferita', show: 'Mostra nella pagina', match: 'corrispondenza', haveOf: (n, m) => `Hai ${n} competenze obbligatorie su ${m}`, back: 'Torna all’annuncio',
  },
};
const J = () => TL[st.lang], TLJ = NOCV.JOBS;
const TLP = [
  { target: 'summary', op: 'replace', path: 'basics.headline', now: 'Frontend developer, React and TypeScript', text: 'Frontend developer: React, TypeScript and design systems in Storybook', reason: { en: 'The posting asks for Storybook. Your strongest example is the design system.', it: 'L’annuncio chiede Storybook. Il tuo esempio più forte è il design system.' } },
  { target: 'e1a9k2', op: 'replace', hl: true, now: 'Built and documented a 40-component design system in Storybook used by three product teams.', text: 'Built a 40-component design system in React and TypeScript, documented it in Storybook, and saw it used by three product teams.', reason: { en: 'Names React and TypeScript, both required, next to the work that shows them.', it: 'Cita React e TypeScript, entrambi obbligatori, accanto al lavoro che li dimostra.' } },
  { target: 'e1a9k2', op: 'add', hl: true, now: null, text: 'Worked in React and TypeScript, with Testing Library for component tests.', reason: { en: 'Testing Library is preferred. It’s tagged on this job but the text never mentions it.', it: 'Testing Library è tra le preferite. È associata a questo lavoro, ma il testo non la cita.' } },
  { target: 'e7f3m1', op: 'replace', hl: true, now: 'Delivered 12 client sites and two React booking apps.', text: 'Delivered two React booking apps and 12 client sites.', reason: { en: 'Puts the React work first.', it: 'Mette prima il lavoro in React.' } },
  { target: 'e7f3m1', op: 'remove', hl: true, now: 'Client work for retail and hospitality.', text: null, reason: { en: 'Repeats the description, and this job doesn’t ask about it.', it: 'Ripete la descrizione, e questo annuncio non lo richiede.' } },
  { target: 'p5t2c9', op: 'replace', field: 'description', now: 'An accessible, keyboard-first date picker for React.', text: 'A date picker for React, written in TypeScript: accessible and keyboard-first.', reason: { en: 'TypeScript is required and tagged on this project, but the text doesn’t say so.', it: 'TypeScript è obbligatorio e associato a questo progetto, ma il testo non lo dice.' } },
];
const tl = { job: 1, timer: 0, cap: false };
const jobOf = () => TLJ.find(j => j.id === tl.job);
const hasSkill = (c, n) => c.skills.some(s => M.SKILL[s.skillId].en === n);
const gapsOf = (c, j) => j.skills.filter(([n]) => !hasSkill(c, n));
const matchOf = (c, j) => { const w = x => x === 'req' ? 2 : 1, a = j.skills.reduce((n, [, i]) => n + w(i), 0); return Math.round(100 * j.skills.reduce((n, [s, i]) => n + (hasSkill(c, s) ? w(i) : 0), 0) / a); };
const jv = () => ai.step === 7 ? ai.v : 'J1';
const tlR = () => ai.res[keyOf('tailor')];
const tlOpen = () => !!(tlR() && ai.open[keyOf('tailor')]);
const tlName = tg => tg === 'summary' ? J().head : entryTitle(findEntry(tg).sec, findEntry(tg).e);
Object.keys(AIT).forEach(l => { AIT[l].loading.tailor = ''; AIT[l].sends.tailor = TL[l].sends; });

// ---------- request: suggestions arrive one by one ----------
const baseY = { request, body, hook, render, dialog, editorB, answer, paperEntry, pin, paint };
request = function (target, provider) {
  if (target !== 'tailor') return baseY.request(target, provider);
  const k = keyOf('tailor'); clearInterval(tl.timer); ai.pop = null; ai.open[k] = true; st.focus = '#aih-tailor'; AIT[st.lang].loading.tailor = J().load(jobOf().company);
  if (!ai.seen) { ai.res[k] = { status: 'notice', provider, job: tl.job }; return render(); }
  if (!['ready', 'loading', 'none', 'allwithheld'].includes(ai.next)) { ai.res[k] = { ...settle('tailor', ai.next, provider), job: tl.job }; say(errText(ai.res[k])); return render(); }
  ai.res[k] = { status: 'loading', provider, job: tl.job }; say(J().load(jobOf().company)); render();
  if (ai.next === 'loading') return;
  let i = 0; const r = { status: 'ready', provider, model: MODEL.entry[provider], at: clock(), props: [], withheld: 0, streaming: true, job: tl.job };
  tl.timer = setInterval(() => {
    const end = ai.next !== 'ready' || i >= TLP.length;
    if (!end) r.props.push({ ...TLP[i], id: 'p' + i++, state: 'open' });
    else { clearInterval(tl.timer); r.streaming = false; r.at = clock(); r.withheld = ai.next === 'none' ? 0 : 1; ai.left = Math.max(0, ai.left - 11); say(r.props.length ? A().arrived(r.props.filter(p => p.state === 'open').length, r.withheld) : r.withheld ? A().withheld(1) : A().none); }
    ai.res[k] = r; if (keyOf('tailor') === k && st.screen === 'editor') render();
  }, 650);
};
// ---------- pieces ----------
const card = p => p.state !== 'open' ? `<li class="done">${receipt('tailor', p)}</li>` : `<li data-prop="${p.id}"><div><p class="pop1">${esc(opLabel(p))}</p><p class="ptx" lang="${cv().language}"><span aria-hidden="true">${inline(p)}</span>${srBoth(p)}</p>${why(p)}</div>${acts('tailor', p)}</li>`;
const tlShown = r => r.props.filter(p => p.state === 'open' || p.fresh !== false);
function gapBlock() {
  const g = gapsOf(cv(), jobOf()); if (!g.length) return '';
  return `<div class="tlg"><h4>${esc(J().gapH)}</h4><ul>${g.map(([n, i]) => `<li>${i === 'req' ? `<span class="c gap">${ic('x', 'i s')}${esc(n)}</span>` : `<span class="c opt">${esc(n)}</span>`} <span class="meta">${esc(i === 'req' ? J().req : J().opt)}</span></li>`).join('')}</ul><p class="meta">${esc(J().gapP)}</p></div>`;
}
body = function (target, r) {
  if (target !== 'tailor') return baseY.body(target, r);
  const sh = tlShown(r), groups = [...new Set(sh.map(p => p.target))], more = r.streaming ? `<p class="aiw"><span class="spin" aria-hidden="true"></span><span>${esc(J().more)}</span></p>` : '';
  const none = !r.streaming && !sh.length ? (r.props.length || !r.withheld ? `<div class="aib"><p>${esc(r.props.length ? A().done : A().none)}</p></div>` : '') : '';
  const list = groups.map(g => { const ps = sh.filter(p => p.target === g), n = ps.filter(p => p.state === 'open').length;
    return jv() === 'J2' ? `<li><button class="lnk" data-tl="goto" data-e="${g}">${esc(tlName(g))}</button><span class="meta">${n ? esc(J().left(n)) : `${ic('check', 'i s')}${esc(J().answered)}`}</span></li>`
      : `<section class="tlgr" aria-label="${esc(tlName(g))}"><button class="lnk tlt" data-tl="show" data-e="${g}" aria-label="${esc(tlName(g))}. ${esc(J().show)}">${esc(tlName(g))}</button><ul class="pc">${ps.map(card).join('')}</ul></section>`; }).join('');
  return `${none}${jv() === 'J2' && list ? `<ul class="trl tll">${list}</ul>` : list}${more}${gapBlock()}`;
};
hook = function (target) {
  if (target !== 'tailor') return baseY.hook(target);
  const r = tlR(), n = r && r.status === 'ready' ? r.props.filter(p => p.state === 'open').length : 0; if (tlOpen() || !n) return '';
  return `<button class="btn" id="hook-tailor" data-ai="reopen" data-t="tailor">${ic('sparkle', 'i s')}${esc(J().title(TLJ.find(j => j.id === r.job).company))} (${n})</button>`;
};
const tlPanel = () => panel('tailor').replace(/(<h3 id="aih-tailor" tabindex="-1">)([^<]*)/, (m, a, b) => a + (b === esc(A().title) ? esc(J().title(jobOf().company)) : b));
editorB = function (mode) {
  const r = baseY.editorB(mode); if (cv().needsRepair || PHONE.matches) return r;
  r.main = r.main.replace('<button class="btn" data-act="clone"', () => `${hook('tailor') || (tlOpen() ? '' : `<button class="btn" id="hook-tailor" data-tl="pick">${ic('sparkle', 'i s')}${esc(J().edBtn)}</button>`)}<button class="btn" data-act="clone"`);
  if (!tlOpen()) return r;
  tl.job = tlR().job; const p = tlPanel();
  if (WIDE.matches) r.plane = r.plane.replace(/(<div class="dhead">[\s\S]*?<\/button><\/div>)/, (m) => `${m}<div class="tlp">${p}</div>`); else r.main = r.main.replace('<div class="desk">', () => `<div class="tlp">${p}</div><div class="desk">`);
  return r;
};
// J2: the suggestions sit in the tray of the entry they change.
const tray2 = g => { const r = tlR(); if (jv() !== 'J2' || !tlOpen() || r.status !== 'ready') return ''; const ps = tlShown(r).filter(p => p.target === g); return ps.length ? `<section class="ai vA" aria-label="${esc(J().title(jobOf().company))}"><div class="aih"><h3>${esc(J().title(jobOf().company))}</h3></div><ul class="pc">${ps.map(card).join('')}</ul></section>` : ''; };
paperEntry = function (sec, e, mode) { const h = baseY.paperEntry(sec, e, mode); return STATIC || mode !== 'tray' || !isSel(e.id) ? h : h.replace(/(<div class="tray"[^>]*>)/, (m) => m + tray2(e.id)); };
pin = function (path, ...a) { const h = baseY.pin(path, ...a); return STATIC || path !== 'summary' || !isSel('summary') ? h : h.replace('<div class="tray">', () => '<div class="tray">' + tray2('summary')); };
const secOf = g => g === 'summary' ? 'summary' : findEntry(g).sec;
answer = function (target, id, state) {
  if (target === 'tailor' && jv() === 'J2') { const o = tlR().props.filter(x => x.state === 'open'), i = o.findIndex(x => x.id === id), rest = o.filter(x => x.id !== id), n = rest[Math.min(i, rest.length - 1)]; if (n) st.sel = { kind: 'entry', section: secOf(n.target), id: n.target }; }
  baseY.answer(target, id, state);
};
// J1: outline the line a suggestion is about (nothing is selected on the page).
['mouseover', 'focusin'].forEach(ev => document.addEventListener(ev, e => {
  const li = e.target.closest && e.target.closest('#ai-tailor [data-prop], .tray [data-prop]'); if (!li || !tlOpen() || tlR().status !== 'ready') return;
  const p = tlR().props.find(x => x.id === li.dataset.prop); document.querySelectorAll('.tgt').forEach(x => x.classList.remove('tgt'));
  if (p && p.state === 'open' && p.op !== 'add') document.getElementById(fid(pathOf(p) || 'x'))?.classList.add('tgt');
}));

// ---------- the job panel on Search ----------
function jobsPage() {
  const S = NOCV.S[st.lang], j = jobOf(), a = byId(st.activeId), full = st.cvs.length >= cap();
  const ch = ([n, i]) => hasSkill(a, n) ? `<span class="c ok">${ic('check', 'i s')}${esc(n)}</span>` : i === 'req' ? `<span class="c gap">${ic('x', 'i s')}${esc(n)}</span>` : `<span class="c opt">${esc(n)}</span>`;
  const main = `<div class="head"><h1>${esc(S.search)}</h1></div><p class="scope">${esc(S.scope)}</p><table class="tbl"><thead><tr><th><button>${esc(S.colTitle)}</button></th><th class="r"><button>${esc(S.colMatch)}</button></th><th><button>${esc(S.colPosted)}</button></th></tr></thead><tbody>${TLJ.map(x => `<tr aria-selected="${x.id === j.id}" data-tl="job" data-j="${x.id}"><td class="c-title"><b>${esc(x.title)}</b><div class="meta">${esc(x.company)} · ${esc(x.where)}</div><div class="chips">${x.skills.map(ch).join(' ')}</div></td><td class="r"><b>${matchOf(a, x)}%</b></td><td class="meta nowrap">${esc(x.posted)}</td></tr>`).join('')}</tbody></table>`;
  const req = j.skills.filter(x => x[1] === 'req'), oth = j.skills.filter(x => x[1] !== 'req');
  const plane = `<aside class="detail jdet" aria-label="${esc(j.title)}"><h2 class="jt">${esc(j.title)}</h2><div class="meta">${esc(j.company)} · ${esc(j.where)}</div><div class="meta">${esc(j.salary)} · ${esc(j.posted)}</div>
    <div class="fitfig" style="margin-top:14px"><div class="fig">${matchOf(a, j)}<small>%</small></div><div class="figsub">${esc(J().haveOf(req.filter(x => hasSkill(a, x[0])).length, req.length))}</div></div>
    <div class="jbtns"><button class="btn next">${esc(S.save)}</button><button class="btn">${esc(S.open)}</button></div>
    ${PHONE.matches ? '' : `<div class="jtl"><button class="btn" id="tl-hook" data-tl="copy">${ic('sparkle', 'i s')}${esc(J().hook)}</button>${tl.cap && full ? `<div role="status" class="tlcap"><p class="msg">${ic('info', 'i s')}<span>${esc(st.role === 'guest' ? t().capGuest(cap()) : t().capMember(cap()))}</span></p><button class="btn sm" id="tl-active" data-tl="active" aria-describedby="tl-capn">${esc(J().capB)}</button><p class="meta" id="tl-capn">${esc(J().capN)}</p>${disclosure('tailor', ai.provider)}</div>` : ''}</div>`}
    <h3 class="h3">${esc(S.req)} · ${req.length}</h3><div class="chips">${req.map(ch).join(' ')}</div><h3 class="h3">${esc(S.pref)} · ${oth.length}</h3><div class="chips">${oth.map(ch).join(' ')}</div></aside>`;
  return { main, plane };
}
render = function () {
  if (st.screen !== 'jobs') return baseY.render();
  document.documentElement.lang = st.lang; document.documentElement.dataset.theme = st.theme; const r = jobsPage();
  WIDE.matches ? paint(r.main, true, r.plane) : paint(r.plane.replace('<aside', '<section').replace('</aside>', '</section>') + r.main, false, '');
  const n = document.querySelectorAll('.rail .nv'); n.forEach(x => x.removeAttribute('aria-current')); n[0].setAttribute('aria-current', 'page');
};
// Results arriving must not move the page or the plane.
paint = function (...a) {
  const keep = ai.step === 7 && ['.main', '.detail'].map(s => [s, document.querySelector(s)]).map(([s, e]) => [s, e ? e.scrollTop : 0]), was = tl.scr; tl.scr = st.screen + st.cvId;
  const f = st.focus; baseY.paint(...a); if (keep && was === tl.scr) keep.forEach(([s, y]) => { const e = document.querySelector(s); if (e) e.scrollTop = y; });
  if (keep && f) document.activeElement.scrollIntoView({ block: 'nearest' });
};
dialog = function () {
  const d = st.dialog; if (!d || !['tlcopy', 'tlpick'].includes(d.type)) return baseY.dialog();
  const j = jobOf(), copy = d.type === 'tlcopy', c = copy ? byId(st.activeId) : cv();
  return `<div class="scrim on"></div><div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-h"><h2 id="dlg-h">${esc(copy ? J().dH : J().pH)}</h2>${copy ? `<p class="meta">${esc(j.title)} · ${esc(j.company)}</p>` : ''}<p>${esc(copy ? J().dP(c.name) : J().pP(c.name))}</p>
    ${copy ? `<div class="fld"><div class="fl"><label for="tl-name">${esc(J().name)}</label></div><input id="tl-name" maxlength="80" value="${esc(`${c.name} · ${j.company}`.slice(0, 80))}"></div>`
      : `<fieldset class="fld rad tlj"><legend class="flbl">${esc(J().jobs)}</legend>${TLJ.slice(0, 5).map(x => `<label class="chk"><input type="radio" name="tlj" id="tlj-${x.id}" value="${x.id}" ${x.id === tl.job ? 'checked' : ''}><span><b>${esc(x.title)}</b> <span class="meta">${esc(x.company)}</span></span></label>`).join('')}</fieldset>`}
    ${disclosure('tailor', ai.provider)}<div class="dacts"><button class="btn" data-tl="cancel">${esc(A().cancel)}</button><button class="btn ink" data-tl="${copy ? 'docopy' : 'dopick'}">${ic('sparkle', 'i s')}${esc(copy ? J().go : J().pGo)}</button></div></div>`;
};
function tlCopy(name) {
  const src = byId(st.activeId); st.cvId = src.id; st.dialog = null; doClone({ name: name || `${src.name} · ${jobOf().company}`, roleId: src.targetRoleId, language: src.language });
  st.toast = null; st.sel = null;
}
window.addEventListener('click', e => {
  const el = e.target.closest('[data-tl]'); if (!el) return; e.stopPropagation();
  switch (el.dataset.tl) {
    case 'job': tl.job = +el.dataset.j; tl.cap = false; break;
    case 'copy': if (st.cvs.length >= cap()) { tl.cap = true; st.focus = '#tl-hook'; break; } st.dialog = { type: 'tlcopy' }; st.focus = '#tl-name'; break;
    case 'pick': st.dialog = { type: 'tlpick' }; st.focus = `#tlj-${tl.job}`; break;
    case 'cancel': { const c = st.dialog.type === 'tlcopy'; st.dialog = null; st.focus = c ? '#tl-hook' : '#hook-tailor'; break; }
    case 'docopy': tlCopy(document.getElementById('tl-name').value.trim()); return request('tailor', ai.provider);
    case 'dopick': tl.job = +document.querySelector('[name=tlj]:checked').value; st.dialog = null; st.sel = null; return request('tailor', ai.provider);
    case 'active': st.cvId = st.activeId; st.screen = 'editor'; st.sel = null; tl.cap = false; return request('tailor', ai.provider);
    case 'goto': { const g = el.dataset.e, p = tlR().props.find(x => x.target === g && x.state === 'open'); st.sel = { kind: 'entry', section: secOf(g), id: g }; if (p) st.focus = `#ac-tailor-${p.id}`; break; }
    case 'show': document.querySelector(`.paper [data-entry="${el.dataset.e}"]`)?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return;
  }
  render();
}, true);
window.addEventListener('keydown', e => { if (e.key === 'Escape' && st.dialog && st.dialog.type.startsWith('tl')) { const c = st.dialog.type === 'tlcopy'; e.stopPropagation(); st.dialog = null; st.focus = c ? '#tl-hook' : '#hook-tailor'; render(); } }, true);
function tlStart() {
  const k = q.get('tl') || 'ready'; tr.open = false; st.sel = null; st.dialog = null; tl.job = 1; tl.cap = false; st.cvId = st.activeId;
  if (k === 'pick') { st.screen = 'editor'; st.dialog = { type: 'tlpick' }; return; }
  if (['job', 'dialog', 'cap'].includes(k)) { st.screen = 'jobs'; if (k === 'dialog') st.dialog = { type: 'tlcopy' }; if (k === 'cap') { while (st.cvs.length < cap()) st.cvs.push({ ...M.clone(st.cvs[0]), id: 'x' + st.cvs.length, clonedFrom: null }); tl.cap = true; } return; }
  tlCopy(); if (k === 'stream') return request('tailor', ai.provider);
  const x = keyOf('tailor'); ai.open[x] = true; ai.res[x] = { status: 'ready', provider: ai.provider, model: MODEL.entry[ai.provider], at: clock(), props: TLP.map((p, i) => ({ ...p, id: 'p' + i, state: 'open' })), withheld: 1, job: 1 };
  if (jv() === 'J2') st.sel = { kind: 'entry', section: 'experience', id: 'e1a9k2' };
}
document.addEventListener('change', e => { if (e.target.dataset.aipr === 'step') { if (ai.step === 7) tlStart(); render(); } });
if (ai.step === 7 && !FRAME) { tlStart(); render(); }
