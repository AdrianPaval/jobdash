// PROTOTYPE, THROWAWAY. Issue 31, P4c: Translate with AI (ADR 0027 feature 4). ?step=6&v=T1|T2
//   T1 Proposed page · T2 Side sheet      where the translation is reviewed before it replaces the text
// ?tr=idle | stream | ready | part | done opens it there. The "AI:" menu decides what a new request gets. MOCKED: a stream is a timer.
// Only the ADR's translatable fields are sent; names of companies, schools and projects, places, dates and links are copied.
const TX = {
  en: {
    btn: 'Translate with AI', sends: w => `Sends your CV’s text, without your name or contact details, to ${w}`, h: 'Translation', sec: { top: 'Headline and profile', experience: 'Experience', projects: 'Projects', education: 'Education' },
    accept: 'Accept section', keep: 'Keep original', orig: 'Show original', hide: 'Hide original', accepted: 'Accepted', kept: 'Original kept', undo: 'Undo', working: 'Translating…', colO: 'Original', colT: 'Translation',
    prog: (n, m) => `Sections answered: ${n} of ${m}`, note: 'Your CV changes one section at a time, when you accept it. Editing is paused while you review.', noteS: 'Your CV changes one section at a time, when you accept it.',
    same: 'Names, places, dates and links stay as they are.', later: 'Finish later', done: 'Back to editing', started: 'Translating your CV.', ready: n => `Translation ready. ${n} sections to review.`, allDone: 'Every section is answered.',
    withheld: 'Left in English: the numbers in the translation didn’t match.', withheldN: '1 line left in English: the numbers in its translation didn’t match. Translate it yourself after the review.',
    left: n => n === 1 ? 'Translation: 1 section left to review.' : `Translation: ${n} sections left to review.`, cont: 'Continue', edited: 'You changed this line, so it stays as you wrote it.',
  },
  it: {
    btn: 'Traduci con l’AI', sends: w => `Invia il testo del CV, senza nome né contatti, a ${w}`, h: 'Traduzione', sec: { top: 'Titolo e profilo', experience: 'Esperienza', projects: 'Progetti', education: 'Formazione' },
    accept: 'Accetta sezione', keep: 'Tieni l’originale', orig: 'Mostra originale', hide: 'Nascondi originale', accepted: 'Accettata', kept: 'Originale mantenuto', undo: 'Annulla', working: 'Traduzione in corso…', colO: 'Originale', colT: 'Traduzione',
    prog: (n, m) => `Sezioni completate: ${n} su ${m}`, note: 'Il CV cambia una sezione alla volta, quando la accetti. Durante la revisione non puoi modificare il testo.', noteS: 'Il CV cambia una sezione alla volta, quando la accetti.',
    same: 'Nomi, luoghi, date e link restano invariati.', later: 'Finisci più tardi', done: 'Torna alla modifica', started: 'Traduzione del CV in corso.', ready: n => `Traduzione pronta. ${n} sezioni da rivedere.`, allDone: 'Hai completato tutte le sezioni.',
    withheld: 'Rimasto in inglese: i numeri della traduzione non corrispondevano.', withheldN: '1 riga è rimasta in inglese: i numeri della traduzione non corrispondevano. Traducila tu dopo la revisione.',
    left: n => n === 1 ? 'Traduzione: resta 1 sezione da rivedere.' : `Traduzione: restano ${n} sezioni da rivedere.`, cont: 'Continua', edited: 'Hai modificato questa riga: resta come l’hai scritta.',
  },
};
const X6 = () => TX[st.lang], SECS = ['top', 'experience', 'projects', 'education'];
// [section, path, translation]; null = withheld by the number check.
const TRF = [
  ['top', 'basics.headline', 'Sviluppatore frontend, React e TypeScript'],
  ['top', 'summary', 'Sviluppatore frontend con sei anni di esperienza nella creazione di interfacce React accessibili e veloci per team di logistica ed e-commerce. Mi stanno a cuore i design system, i test e la cura dei dettagli per chi usa tecnologie assistive.'],
  ['experience', 'experience.e1a9k2.role', 'Sviluppatore frontend'],
  ['experience', 'experience.e1a9k2.highlights.0', 'Ho guidato il passaggio del tracker delle spedizioni da una vecchia SPA a Next.js, riducendo il primo caricamento da 4,1 s a 1,3 s.'],
  ['experience', 'experience.e1a9k2.highlights.1', 'Ho creato e documentato in Storybook un design system di 40 componenti usato da tre team di prodotto.'],
  ['experience', 'experience.e1a9k2.highlights.2', 'Ho portato il tracker a WCAG 2.2 AA e introdotto controlli automatici di accessibilità in CI.'],
  ['experience', 'experience.e7f3m1.role', 'Sviluppatore web'],
  ['experience', 'experience.e7f3m1.description', 'Lavoro in agenzia per clienti del commercio al dettaglio e dell’ospitalità.'],
  ['experience', 'experience.e7f3m1.highlights.0', null],
  ['experience', 'experience.e7f3m1.highlights.1', 'Ho migrato un back office da AngularJS a React e Redux.'],
  ['experience', 'experience.e2q8z4.role', 'Sviluppatore junior'],
  ['experience', 'experience.e2q8z4.highlights.0', 'Ho curato la manutenzione delle pagine di marketing e di una dashboard interna in jQuery.'],
  ['projects', 'projects.p5t2c9.role', 'Autore e maintainer'],
  ['projects', 'projects.p5t2c9.description', 'Un date picker per React accessibile e pensato prima di tutto per la tastiera.'],
  ['projects', 'projects.p5t2c9.highlights.0', 'Circa 900 stelle su GitHub; usato in due progetti del settore pubblico.'],
  ['education', 'education.d1u4n8.qualification', 'Laurea triennale in Informatica'],
].map(([sec, path, text], i) => ({ sec, path, text, i }));
const TRCV = 'cv_it';
const tr = { status: 'idle', got: 0, sec: {}, src: {}, orig: {}, open: false, timer: 0 };
const trMode = () => ai.step === 6 ? ai.v : 'T1';
const trOn = () => tr.open && st.cvId === TRCV && st.screen === 'editor' && !PHONE.matches;
const gotSec = s => tr.status === 'ready' || TRF.filter(f => f.sec === s).every(f => f.i < tr.got);
const openSecs = () => SECS.filter(s => tr.sec[s] === 'open');
const touched = f => tr.sec[f.sec] === 'open' && getPath(cv(), f.path) !== tr.src[f.i];
function trBegin(status, provider) {
  clearInterval(tr.timer); const c = byId(TRCV);
  Object.assign(tr, { status, got: status === 'ready' ? TRF.length : 0, provider: provider || ai.provider, at: clock(), open: true, orig: {} });
  SECS.forEach(s => { tr.sec[s] = 'open'; }); TRF.forEach(f => { tr.src[f.i] = getPath(c, f.path); });
}
function trAsk(provider) {
  if (!ai.seen) { tr.status = 'notice'; tr.provider = provider; st.focus = '#tr-h'; return render(); }
  if (['guest', 'member', 'days30', 'pool', 'global', 'rate', 'down', 'invalid'].includes(ai.next)) { Object.assign(tr, { status: 'error', err: ai.next, provider, open: false }); st.focus = '#tr-h'; say(errText(tr)); return render(); }
  trBegin('stream', provider); st.focus = '#tr-h'; say(X6().started); render();
  tr.timer = setInterval(() => {
    tr.got++; if (tr.got >= TRF.length) { clearInterval(tr.timer); tr.status = 'ready'; tr.at = clock(); ai.left = Math.max(0, ai.left - 20); say(X6().ready(openSecs().length)); }
    if (trOn()) { const m = document.getElementById('main'), y = m.scrollTop, sh = document.querySelector('.trsheet .trb'), sy = sh && sh.scrollTop; render(); m.scrollTop = y; if (sh) document.querySelector('.trsheet .trb').scrollTop = sy; }
  }, 420);
}
function trAnswer(s, how) {
  const c = cv();
  if (how === 'accepted') { TRF.filter(f => f.sec === s && f.text && !touched(f)).forEach(f => setPath(c, f.path, f.text)); touch(c); saveNow(); }
  tr.sec[s] = how; const n = openSecs().find(gotSec);
  st.focus = n ? `#tra-${n}` : '#tr-done'; say(`${X6().sec[s]}: ${how === 'accepted' ? X6().accepted : X6().kept}. ${openSecs().length ? X6().prog(SECS.length - openSecs().length, SECS.length) : X6().allDone}`);
}
function trUndo(s) { const c = cv(); if (tr.sec[s] === 'accepted') { TRF.filter(f => f.sec === s && f.text && getPath(c, f.path) === f.text).forEach(f => setPath(c, f.path, tr.src[f.i])); touch(c); saveNow(); } tr.sec[s] = 'open'; st.focus = `#tra-${s}`; say(A().undone); }

// ---------- pieces ----------
const trDisc = p => `<p class="disc" id="tr-disc">${esc(X6().sends(A().who[p]))} · <a class="lnk" href="#" data-ai="noop">${esc(A().privacy)}</a></p>`;
const secActs = s => tr.sec[s] !== 'open' ? `<span class="rcpt">${ic(tr.sec[s] === 'accepted' ? 'check' : 'x', 'i s')}<b>${esc(X6()[tr.sec[s]])}</b> <button class="lnk" data-tr="undo" data-s="${s}" aria-label="${esc(X6().undo)}: ${esc(X6().sec[s])}">${esc(X6().undo)}</button></span>`
  : !gotSec(s) ? `<span class="meta trw"><span class="spin" aria-hidden="true"></span>${esc(X6().working)}</span>`
  : `<span class="tra"><button class="btn sm ink" id="tra-${s}" data-tr="yes" data-s="${s}" aria-label="${esc(X6().accept)}: ${esc(X6().sec[s])}">${ic('check', 'i s')}${esc(X6().accept)}</button><button class="btn sm" data-tr="no" data-s="${s}" aria-label="${esc(X6().keep)}: ${esc(X6().sec[s])}">${esc(X6().keep)}</button></span>`;
const trFoot = () => `${tr.status === 'ready' ? `<p class="aiw">${ic('eye', 'i s')}<span>${esc(X6().withheldN)}</span></p>` : ''}<p class="aiw">${ic('info', 'i s')}<span>${esc(X6().same)}</span></p>`;
const trAttr = () => `<p class="meta">${tr.status === 'ready' ? `${esc(MODEL.entry[tr.provider])} · ${esc(tr.at)}` : esc(X6().working)}</p>`;
const trExit = () => openSecs().length ? `<button class="btn" id="tr-later" data-tr="close">${esc(X6().later)}</button>` : `<button class="btn ink" id="tr-done" data-tr="close">${esc(X6().done)}</button>`;

// T1: the page as it would print, read-only, with a strip per section.
function trPage() {
  const c = cv(), d = M.clone(c);
  TRF.forEach(f => { if (tr.sec[f.sec] === 'open' && f.i < tr.got && f.text && !touched(f)) setPath(d, f.path, f.text); });
  const box = document.createElement('div'); box.innerHTML = pdfPage(d); const pg = box.querySelector('.paper');
  TRF.forEach(f => {
    if (tr.sec[f.sec] !== 'open') return; const now = getPath(d, f.path), id = f.path.split('.')[1];
    const host = f.sec === 'top' ? pg : pg.querySelector(`[data-entry="${id}"]`), el = [...host.querySelectorAll('.pt')].find(x => x.textContent === now && !x.dataset.f); if (!el) return;
    el.dataset.f = f.i; const got = f.i < tr.got, mark = got && (!f.text || touched(f));
    el.classList.add(!got ? 'trwait' : mark ? 'trheld' : 'trnew'); if (!got || mark) el.lang = 'en';
    if (mark) el.insertAdjacentHTML('afterend', `<span class="trnote">${esc(f.text ? X6().edited : X6().withheld)}</span>`);
    else if (got && tr.orig[f.sec]) el.insertAdjacentHTML('afterend', `<span class="trorig" lang="en">${esc(tr.src[f.i])}</span>`);
  });
  const strip = s => `<div class="trstrip" id="trs-${s}" role="group" aria-label="${esc(X6().sec[s])}"><b>${esc(X6().sec[s])}</b>${tr.sec[s] === 'open' && gotSec(s) ? `<button class="lnk" id="tro-${s}" data-tr="orig" data-s="${s}" aria-pressed="${!!tr.orig[s]}">${esc(tr.orig[s] ? X6().hide : X6().orig)}</button>` : ''}${secActs(s)}</div>`;
  pg.insertAdjacentHTML('afterbegin', strip('top'));
  ['experience', 'projects', 'education'].forEach(s => pg.querySelector(`[data-sec="${s}"]`).closest('.psec').insertAdjacentHTML('beforebegin', strip(s)));
  return box.innerHTML;
}
const trPanel = () => `<div class="trh"><h2 class="dt" id="tr-h" tabindex="-1">${esc(X6().h)}</h2>${chip('translate')}</div>${trAttr()}
  <p>${esc(X6().note)}</p><p class="meta" id="tr-prog">${esc(X6().prog(SECS.length - openSecs().length, SECS.length))}</p>
  <ul class="trl">${SECS.map(s => `<li><button class="lnk" data-tr="jump" data-s="${s}">${esc(X6().sec[s])}</button><span class="meta">${tr.sec[s] === 'accepted' ? ic('check', 'i s') : ''}${esc(tr.sec[s] !== 'open' ? X6()[tr.sec[s]] : gotSec(s) ? (st.lang === 'it' ? 'Da rivedere' : 'To review') : X6().working)}</span></li>`).join('')}</ul>
  ${trFoot()}<div class="trx">${trExit()}<button class="btn" data-tr="ask">${esc(A().regen)}</button></div>${trDisc(ai.provider)}`;
// T2: the editor stays as it is; original and translation side by side in a sheet.
const trSheet = () => `<div class="scrim on" data-tr="close"></div><aside class="pplane trsheet" role="dialog" aria-modal="true" aria-labelledby="tr-h"><div class="pph"><h2 class="ph2" id="tr-h" tabindex="-1" style="margin:0">${esc(X6().h)}</h2><span class="meta">${esc(X6().prog(SECS.length - openSecs().length, SECS.length))}</span><span style="flex:1"></span>${chip('translate')}<button class="ib" data-tr="close" aria-label="${esc(A().close)}">${ic('x', 'i s')}</button></div>
  <div class="trb"><p class="meta">${esc(X6().noteS)}</p>${SECS.map(s => `<section class="trsec" aria-labelledby="trt-${s}"><div class="trsh"><h3 class="h3" id="trt-${s}">${esc(X6().sec[s])}</h3>${secActs(s)}</div>${tr.sec[s] !== 'open' ? '' : `<table class="trt"><thead><tr><th scope="col">${esc(X6().colO)}</th><th scope="col">${esc(X6().colT)}</th></tr></thead><tbody>${TRF.filter(f => f.sec === s).map(f => `<tr><td lang="en">${esc(tr.src[f.i])}</td><td>${f.i >= tr.got ? '<span class="trph" aria-hidden="true"></span>' : touched(f) ? `<span class="meta">${esc(X6().edited)}</span>` : f.text ? `<span lang="it">${esc(f.text)}</span>` : `<span class="meta">${esc(X6().withheld)}</span>`}</td></tr>`).join('')}</tbody></table>`}</section>`).join('')}${trFoot()}</div>
  <div class="trx trbar">${trExit()}<button class="btn" data-tr="ask">${esc(A().regen)}</button><span class="meta">${tr.status === 'ready' ? `${esc(MODEL.entry[tr.provider])} · ${esc(tr.at)}` : ''}</span>${trDisc(ai.provider)}</div></aside>`;

// ---------- patches ----------
const baseT = { noticeBar, render, dialog };
noticeBar = function (c, where = 'head') {
  if (c.id !== TRCV || !noticeAt(where)) return baseT.noticeBar(c, where);
  if (PHONE.matches) return baseT.noticeBar(c, where).replace(/<span class="later">[\s\S]*?<\/span>/, ''); // no AI in the editor on phone
  if (trOn() && trMode() === 'T1') return '';
  const n = openSecs().length, wrap = (b, x = '') => `<div class="notice n-${where} trn" role="note">${ic('languages', 'i')}<div>${b}</div>${x}</div>`;
  if (tr.status === 'notice') return wrap(`<b id="tr-h" tabindex="-1">${esc(A().noticeH)}</b><ul>${A().notice.map(x => `<li>${esc(x)}</li>`).join('')}</ul><div class="tra"><button class="btn sm ink" data-tr="gotit">${esc(A().gotIt)}</button><button class="btn sm" data-tr="reset">${esc(A().cancel)}</button></div>${trDisc(tr.provider)}`);
  if (tr.status === 'error') { const e = tr.err, o = other(tr.provider); return wrap(`<b id="tr-h" tabindex="-1">${esc(errText(tr))}</b>${['down', 'invalid', 'rate'].includes(e) ? `<div class="tra"><button class="btn sm" data-tr="ask" data-p="${tr.provider}">${esc(A().retry)}</button>${e === 'down' ? `<button class="btn sm" data-tr="ask" data-p="${o}">${esc(A().useOther(A().short[o]))}</button>` : ''}</div>${trDisc(e === 'down' ? o : tr.provider)}` : ''}`, `<button class="ib" data-tr="reset" aria-label="${esc(t().dismiss)}">${ic('x', 'i s')}</button>`); }
  if (['ready', 'stream'].includes(tr.status)) return n ? wrap(`<b>${esc(X6().left(n))}</b><div class="tra"><button class="btn sm" id="tr-btn" data-tr="open">${esc(X6().cont)}</button></div>`) : '';
  const h = baseT.noticeBar(c, where); return h && h.replace(/<span class="later">[\s\S]*?<\/span>/, () => `<div class="tra"><button class="btn sm" id="tr-btn" data-tr="ask" aria-describedby="tr-disc">${ic('sparkle', 'i s')}${esc(X6().btn)}</button></div>${trDisc(ai.provider)}`);
};
render = function () {
  if (!trOn() || trMode() !== 'T1') return baseT.render();
  document.documentElement.lang = st.lang; document.documentElement.dataset.theme = st.theme;
  const c = cv(), m = document.getElementById('main'), y = m && document.querySelector('.trstrip') ? m.scrollTop : 0;
  const pg = `<div class="rvpage trpage" role="region" aria-label="${esc(X6().h)}">${trPage()}</div>`;
  WIDE.matches ? paint(`${editorHead(c, false)}<div class="b-bar">${saveStatus()}</div>${pg}`, true, `<aside class="detail rev trp" aria-labelledby="tr-h">${trPanel()}</aside>`) : paint(`${editorHead(c, false)}<div class="panel trp">${trPanel()}</div>${pg}`, false, '');
  document.getElementById('main').scrollTop = y; trFit();
  const f = document.activeElement; if (f && f.id && f.id.startsWith('tra-')) f.closest('.trstrip').scrollIntoView({ block: 'nearest' });
};
function trFit() { const w = document.querySelector('.trpage'); if (!w) return; const z = Math.min(1, w.clientWidth / 780); w.querySelector('.paper').style.zoom = z.toFixed(3); w.querySelectorAll('.trstrip').forEach(x => { x.style.zoom = (1 / z).toFixed(3); }); } // the strips keep their size when the page shrinks
addEventListener('resize', trFit); WIDE.addEventListener('change', () => { if (trOn()) render(); });
dialog = function () { return trOn() && trMode() === 'T2' && !st.dialog ? trSheet() : baseT.dialog(); };
function trClose() { tr.open = false; ai.pop = null; st.focus = document.getElementById('tr-btn') || openSecs().length ? '#tr-btn' : '.back'; render(); }
window.addEventListener('click', e => {
  const el = e.target.closest('[data-tr]'); if (!el) return; e.stopPropagation(); const s = el.dataset.s;
  switch (el.dataset.tr) {
    case 'ask': return trAsk(el.dataset.p || ai.provider);
    case 'gotit': ai.seen = true; return trAsk(tr.provider);
    case 'reset': tr.status = 'idle'; st.focus = '#tr-btn'; break;
    case 'open': tr.open = true; st.focus = '#tr-h'; break;
    case 'close': return trClose();
    case 'yes': trAnswer(s, 'accepted'); break;
    case 'no': trAnswer(s, 'kept'); break;
    case 'undo': trUndo(s); break;
    case 'orig': tr.orig[s] = !tr.orig[s]; st.focus = `#tro-${s}`; break;
    case 'jump': { const x = document.getElementById('trs-' + s); x.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); (x.querySelector('button') || x).focus({ preventScroll: true }); return; }
  }
  const b = document.querySelector('.trsheet .trb'), y = b && b.scrollTop; render(); const b2 = document.querySelector('.trsheet .trb'); if (b2 && y) b2.scrollTop = y;
}, true);
window.addEventListener('keydown', e => {
  if (!trOn() || trMode() !== 'T2' || ai.pop) return;
  if (e.key === 'Escape') { e.stopPropagation(); return trClose(); }
  if (e.key === 'Tab') { const f = [...document.querySelectorAll('.trsheet button,.trsheet a')], i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
}, true);
function trStart() {
  st.screen = 'editor'; st.cvId = TRCV; st.sel = null; const k = q.get('tr') || 'ready';
  if (k === 'idle') return; if (k === 'stream') return trAsk(ai.provider);
  trBegin('ready'); if (k === 'part' || k === 'done') { trAnswer('top', 'accepted'); if (k === 'done') SECS.slice(1).forEach(s => trAnswer(s, 'accepted')); }
}
document.addEventListener('change', e => { if (e.target.dataset.aipr === 'step') { if (ai.step === 6) trStart(); else tr.open = false; render(); } });
if (ai.step === 6 && !FRAME) { trStart(); render(); }
