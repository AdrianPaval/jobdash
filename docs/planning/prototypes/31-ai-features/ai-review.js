// PROTOTYPE, THROWAWAY. Issue 31, P4b: the import review (ADR 0026/0028). ?step=4&v=R1|R2|R3
// ?case=text | whole | other | mismatch | partial | clean picks what kind of import is being reviewed. Fictional draft, no AI.
// Flagged fields can be corrected here; everything else is read-only until the CV exists. Skills start unticked: AI never writes skills.
const RV = {
  en: {
    h: 'Review the import', intro: 'Nothing is saved as a CV until you create it. You can edit everything afterwards.', name: 'CV name', lang: 'CV language', langMis: 'The text looks Italian, but the AI read it as English. Check this one.',
    other: 'This CV doesn’t look like English or Italian. We kept its text as it is. Choose the language for headings and dates.', whole: 'This file was read as an image, so we couldn’t check the result against its text. Look it over carefully.', partial: 'Page 3 had no readable text, so nothing from it was imported.',
    toCheck: n => n === 1 ? '1 thing to check' : `${n} things to check`, flag: 'Not found in your file — check it', clean: 'Every field was found in your file.', warnH: 'Changed to fit', warns: ['“Spring 2018” isn’t a month or a year, so the start date at Lattice is empty.', 'One highlight was longer than 300 characters and was cut.'],
    skH: 'Skills found', skNote: 'Tick the ones that are really yours. Only those are added.', ticked: (n, m) => `${n} of ${m} ticked`, unres: 'Also mentioned, but not in our skill list', noSk: 'No skills ticked. You can add them later, but match scores need them.',
    create: 'Create CV', discard: 'Discard', orig: 'Open original file', page: 'How it will look', fields: { organisation: 'Company or organisation', start: 'Start', hl: 'Highlight' }, next: 'Next', prev: 'Back', steps: ['Content', 'Skills', 'Name and language'], from: 'from', missing: 'Empty', attr: m => `Read by ${m}`,
  },
  it: {
    h: 'Rivedi l’importazione', intro: 'Finché non crei il CV, non viene salvato nulla come CV. Dopo potrai modificare tutto.', name: 'Nome del CV', lang: 'Lingua del CV', langMis: 'Il testo sembra italiano, ma l’AI l’ha letto come inglese. Controlla questo campo.',
    other: 'Questo CV non sembra in italiano o in inglese. Abbiamo lasciato il testo com’è. Scegli la lingua per titoli e date.', whole: 'Il file è stato letto come immagine, quindi non abbiamo potuto confrontare il risultato con il testo. Controllalo con attenzione.', partial: 'La pagina 3 non aveva testo leggibile, quindi non è stato importato nulla da lì.',
    toCheck: n => n === 1 ? '1 cosa da controllare' : `${n} cose da controllare`, flag: 'Non trovato nel tuo file: controllalo', clean: 'Tutti i campi sono stati trovati nel tuo file.', warnH: 'Adattato al formato', warns: ['“Primavera 2018” non è un mese né un anno, quindi la data di inizio in Lattice è vuota.', 'Un punto superava i 300 caratteri ed è stato accorciato.'],
    skH: 'Competenze trovate', skNote: 'Seleziona quelle che hai davvero. Verranno aggiunte solo quelle.', ticked: (n, m) => `${n} selezionate su ${m}`, unres: 'Citate, ma non presenti nel nostro elenco', noSk: 'Nessuna competenza selezionata. Puoi aggiungerle dopo, ma servono per le corrispondenze.',
    create: 'Crea CV', discard: 'Scarta', orig: 'Apri il file originale', page: 'Come apparirà', fields: { organisation: 'Azienda o organizzazione', start: 'Inizio', hl: 'Punto' }, next: 'Avanti', prev: 'Indietro', steps: ['Contenuto', 'Competenze', 'Nome e lingua'], from: 'da', missing: 'Vuoto', attr: m => `Letto da ${m}`,
  },
};
const R = () => RV[st.lang];
const CASES = ['text', 'whole', 'other', 'mismatch', 'partial', 'clean'];
const rv = { kase: CASES.includes(q.get('case')) ? q.get('case') : 'text', draft: null, on: new Set(), step: 0 };
const WIDE = matchMedia('(min-width:1024px)');
function loadDraft() {
  const d = M.clone(M.CVS.find(c => c.id === 'cv_en')), E = d.content.experience;
  Object.assign(d, { id: 'draft', name: 'Alex Rossi CV 2024', targetRoleId: null, clonedFrom: null, language: rv.kase === 'other' ? st.lang : 'en', template: 'letter' });
  E[1].highlights.pop(); E[2].start = null; E[0].organisation = 'Nimbus Logistics Group'; E[1].start = '2019-07';
  if (rv.kase === 'other') { Object.assign(d.content.basics, { headline: 'Développeur frontend, React et TypeScript' }); d.content.summary = 'Développeur frontend avec six ans d’expérience sur des interfaces React accessibles et rapides.'; E[0].highlights = ['Migration du suivi des expéditions vers Next.js : premier chargement réduit de 4,1 s à 1,3 s.']; E[1].highlights = ['Livraison de 12 sites clients et de deux applications de réservation.']; }
  rv.draft = d; rv.on = new Set(); rv.step = 0;
}
const flags = () => ['whole', 'clean', 'other'].includes(rv.kase) ? [] : [{ path: 'experience.e1a9k2.organisation', f: 'organisation' }, { path: 'experience.e7f3m1.start', f: 'start' }, { path: 'experience.e7f3m1.highlights.0', f: 'hl', area: true }];
const warns = () => rv.kase === 'clean' ? [] : R().warns;
const DSK = () => rv.draft.skills.filter(s => !M.SKILL[s.skillId].retired);
const shown = f => { const v = getPath(rv.draft, f.path) || ''; return f.f === 'start' ? fmtYM(v, rv.draft.language) : v; };

// ---------- pieces ----------
const entryOf = f => rv.draft.content.experience.find(e => e.id === f.path.split('.')[1]);
const flagField = (f, i) => `<div class="fld flg"><div class="fl"><label for="rv-${i}">${i + 1}. ${esc(R().fields[f.f])} <span class="meta">· ${esc(entryOf(f).role)}</span></label></div>${f.area ? `<textarea id="rv-${i}" data-rv="${f.path}" rows="2" maxlength="300" aria-describedby="rvn-${i}">${esc(getPath(rv.draft, f.path) || '')}</textarea>` : `<input id="rv-${i}" data-rv="${f.path}" value="${esc(getPath(rv.draft, f.path) || '')}" aria-describedby="rvn-${i}">`}<p class="warn" id="rvn-${i}">${ic('alert', 'i s')}${esc(R().flag)}</p></div>`;
const notes = () => ({ whole: [R().whole], other: [R().other], partial: [R().partial] }[rv.kase] || []).map(m => `<p class="capmsg" role="note">${ic('info', 'i s')}<span>${esc(m)}</span></p>`).join('');
const warnList = () => warns().length ? `<h3 class="h3">${esc(R().warnH)}</h3><ul class="wl">${warns().map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : '';
const checksB = () => `<section class="rvs" aria-labelledby="rc-h"><h2 class="ph2" id="rc-h">${esc(flags().length ? R().toCheck(flags().length) : rv.kase === 'clean' ? R().clean : R().warnH)}</h2>${flags().map(flagField).join('')}${flags().length || rv.kase === 'clean' ? warnList() : warnList().replace(/<h3[\s\S]*?<\/h3>/, '')}</section>`;
const skillsB = () => `<section class="rvs" aria-labelledby="rs-h"><h2 class="ph2" id="rs-h">${esc(R().skH)} <span class="meta" id="rv-n">${esc(R().ticked(rv.on.size, DSK().length))}</span></h2><p class="meta" style="margin:-6px 0 8px">${esc(R().skNote)}</p>
  <ul class="rsk">${DSK().map(s => { const e = [...rv.draft.content.experience, ...rv.draft.content.projects].find(x => x.skillIds.includes(s.skillId)); return `<li><label><input type="checkbox" id="rk-${s.skillId}" data-rk="${s.skillId}" ${rv.on.has(s.skillId) ? 'checked' : ''}><b>${esc(skillNameIn(s.skillId))}</b>${s.level ? `<span class="meta">${esc(s.level === 'native' ? t().native : s.level)}</span>` : ''}${e ? `<span class="meta">${esc(R().from)} ${esc(e.organisation || e.name)}</span>` : ''}</label></li>`; }).join('')}</ul>
  <p class="meta" style="margin-top:10px">${esc(R().unres)}: “SPA”, “back office”.</p></section>`;
const skillNameIn = id => M.SKILL[id][rv.draft.language];
const metaB = () => `<section class="rvs"><div class="fld"><div class="fl"><label for="rv-name">${esc(R().name)}</label></div><input id="rv-name" data-rvname maxlength="80" value="${esc(rv.draft.name)}"></div>
  <div class="fld"><div class="fl"><label for="rv-lang">${esc(R().lang)}</label></div><select id="rv-lang" data-rvlang class="${rv.kase === 'mismatch' ? 'mis' : ''}" ${rv.kase === 'mismatch' ? 'aria-describedby="rv-lm"' : ''}>${['en', 'it'].map(l => `<option value="${l}" ${rv.draft.language === l ? 'selected' : ''}>${esc(l === 'en' ? t().english : t().italian)}</option>`).join('')}</select>${rv.kase === 'mismatch' ? `<p class="warn" id="rv-lm">${ic('alert', 'i s')}${esc(R().langMis)}</p>` : ''}</div></section>`;
const footB = extra => `<div class="rvf">${st.capMsg === 'imp' ? `<p class="capmsg" role="status">${ic('info', 'i s')}${esc(st.role === 'guest' ? t().capGuest(cap()) : t().capMember(cap()))}</p>` : ''}${rv.on.size || (ai.v === 'R3' && rv.step < 2) ? '' : `<p class="meta" id="rv-nosk">${esc(R().noSk)}</p>`}<div class="iacts">${extra || `<button class="btn ink" data-rva="create">${esc(R().create)}</button>`}<button class="btn" data-imp="ask" data-id="${im.view}">${esc(R().discard)}</button></div></div>`;
const pageB = () => `<div class="rvpage" id="rvpage" role="region" aria-label="${esc(R().page)}">${pdfPage(rv.draft)}</div>`;
function markFlags() {
  const pg = document.getElementById('rvpage'); if (!pg) return;
  flags().forEach((f, i) => { const e = pg.querySelector(`[data-entry="${f.path.split('.')[1]}"]`), v = shown(f); const el = f.f === 'start' ? e.querySelector('.pdates') : [...e.querySelectorAll('.pt')].find(x => x.textContent === v); if (el && v) { el.classList.add('flagd'); el.insertAdjacentHTML('beforeend', `<sup>${i + 1}</sup>`); } });
}
// R2: the content as plain sheets, one per section, flagged fields editable in place.
function sectionsB() {
  const c = rv.draft.content, P0 = PRINT[rv.draft.language], fl = flags();
  const at = (path, txt) => { const i = fl.findIndex(f => f.path === path); return i >= 0 ? flagField(fl[i], i) : txt ? `<p class="rvp">${esc(txt)}</p>` : ''; };
  const sheet = (h, b) => `<section class="panel rvsec"><h2 class="ph2">${esc(h)}</h2>${b}</section>`;
  return sheet(t().secBasics, `<p class="rvp"><b>${esc(c.basics.fullName)}</b><br>${esc(c.basics.headline)}<br><span class="meta">${esc([c.basics.email, c.basics.phone, c.basics.location.city].join(' · '))}</span></p>`) + sheet(P0.summary, `<p class="rvp">${esc(c.summary)}</p>`)
    + sheet(P0.experience, c.experience.map(e => `<div class="rve"><p class="rvp"><b>${esc(e.role)}</b> · ${esc(e.organisation)} <span class="meta">${esc(fmtRange(e.start, e.end, rv.draft.language))}</span></p>${fl.some(f => f.path === `experience.${e.id}.organisation`) ? at(`experience.${e.id}.organisation`) : ''}${fl.some(f => f.path === `experience.${e.id}.start`) ? at(`experience.${e.id}.start`) : ''}${e.highlights.map((h, i) => at(`experience.${e.id}.highlights.${i}`, `• ${h}`)).join('')}</div>`).join(''))
    + sheet(P0.projects, c.projects.map(e => `<p class="rvp"><b>${esc(e.name)}</b> <span class="meta">${esc(fmtRange(e.start, e.end, rv.draft.language))}</span><br>${esc(e.description)}</p>`).join('')) + sheet(P0.education, c.education.map(e => `<p class="rvp"><b>${esc(e.qualification)}</b> · ${esc(e.institution)}</p>`).join(''));
}
function reviewPage() {
  if (!rv.draft) loadDraft();
  const x = im.list.find(y => y.id === im.view), v = ai.step === 4 ? ai.v : 'R1';
  const head = `<div class="ebar"><a class="lnk back" href="#" data-imp="back">${ic('back', 'i s')}${esc(I().back)}</a></div><div class="head"><h1 id="imp-h" tabindex="-1">${esc(R().h)}</h1><span class="hacts"><button class="btn" data-ai="noop">${ic('file', 'i s')}${esc(R().orig)}</button></span></div>
    <p class="scope">${esc(x.file)} · ${esc(R().attr(MODEL.skills[x.provider || ai.provider]))} · ${esc(R().intro)}</p>${notes()}`;
  if (v === 'R1') { const side = `${checksB()}${metaB()}${skillsB()}${footB()}`; return WIDE.matches ? { main: `${head}${pageB()}`, plane: `<aside class="detail rev" aria-label="${esc(R().h)}">${side}</aside>` } : { main: `${head}<div class="panel rev">${side}</div>${pageB()}` }; }
  if (v === 'R2') return { main: `${head}<div class="rvcol">${sectionsB()}${warns().length ? `<section class="panel rvsec">${warnList()}</section>` : ''}<div class="panel rvsec">${skillsB()}</div><div class="panel rvsec">${metaB()}</div>${footB()}</div>` };
  const nav = `<ol class="rvst">${R().steps.map((s, i) => `<li ${i === rv.step ? 'aria-current="step"' : ''}><button data-rva="step" data-i="${i}">${i + 1}. ${esc(s)}</button></li>`).join('')}</ol>`;
  const go = `${rv.step ? `<button class="btn" data-rva="step" data-i="${rv.step - 1}">${esc(R().prev)}</button>` : ''}${rv.step < 2 ? `<button class="btn ink" data-rva="step" data-i="${rv.step + 1}">${esc(R().next)}</button>` : `<button class="btn ink" data-rva="create">${esc(R().create)}</button>`}`;
  return { main: `${head}<div class="rvcol">${nav}<div class="panel rvsec">${[() => checksB(), skillsB, metaB][rv.step]()}</div>${rv.step ? '' : pageB()}${footB(go)}</div>` };
}

// ---------- wiring ----------
const baseR = { render };
render = function () {
  const x = st.screen === 'import' && im.list.find(y => y.id === im.view);
  if (!x || x.status !== 'ready') return baseR.render();
  document.documentElement.lang = st.lang; document.documentElement.dataset.theme = st.theme;
  const keep = st.scrollKeep ? document.getElementById('main')?.scrollTop : 0, r = reviewPage(); paint(r.main, !!r.plane, r.plane || ''); if (keep) document.getElementById('main').scrollTop = keep; st.scrollKeep = false; fitPage();
};
function fitPage() { const w = document.getElementById('rvpage'); if (w) w.querySelector('.paper').style.zoom = Math.min(1, w.clientWidth / 780).toFixed(3); markFlags(); }
function openReview() { loadDraft(); im.list = [F('r1', rv.kase === 'whole' ? 'cv-scansione.pdf' : 'Alex-Rossi-CV-2024.pdf', 'ready')]; im.view = 'r1'; st.screen = 'import'; st.sel = null; }
window.revSw = sel => sel('kase', 'Kind of import', CASES.map(k => [k, `import: ${k}`]), rv.kase);
document.addEventListener('input', e => {
  const d = e.target.dataset; if (d.rvname != null) { rv.draft.name = e.target.value; return; }
  if (!d.rv) return; setPath(rv.draft, d.rv, e.target.value || null); const pg = document.getElementById('rvpage'); if (pg) { pg.innerHTML = pdfPage(rv.draft); fitPage(); }
});
document.addEventListener('change', e => {
  const d = e.target.dataset;
  if (d.rk) { const id = +d.rk; e.target.checked ? rv.on.add(id) : rv.on.delete(id); document.getElementById('rv-n').textContent = R().ticked(rv.on.size, DSK().length); const n = document.getElementById('rv-nosk'); if (n) n.hidden = rv.on.size > 0; }
  if (d.rvlang != null) { rv.draft.language = e.target.value; st.focus = '#rv-lang'; const s = document.querySelector('.rev.detail')?.scrollTop; render(); const p = document.querySelector('.rev.detail'); if (p) p.scrollTop = s; }
  if (d.aipr === 'kase') { rv.kase = e.target.value; openReview(); render(); }
  if (d.aipr === 'step') { if (ai.step === 4) openReview(); else if (ai.step < 3) st.screen = 'editor'; render(); }
});
document.addEventListener('click', e => {
  const el = e.target.closest('[data-rva]'); if (!el) return; e.stopPropagation();
  if (el.dataset.rva === 'step') { rv.step = +el.dataset.i; st.focus = '#imp-h'; return render(); }
  if (st.cvs.length >= cap()) { st.capMsg = 'imp'; return render(); }
  const c = M.clone(rv.draft); c.id = 'cv_' + M.newId(); c.name = c.name.trim() || 'CV'; c.skills = c.skills.filter(s => rv.on.has(s.skillId)); c.createdAt = c.updatedAt = new Date().toISOString();
  ['experience', 'projects'].forEach(k => c.content[k].forEach(x => { x.skillIds = x.skillIds.filter(i => rv.on.has(i)); }));
  st.cvs.unshift(c); st.cvId = c.id; st.screen = 'editor'; st.sel = null; im.list = im.list.filter(y => y.id !== im.view); im.view = null; st.capMsg = null; ai.undo = null; if (!st.activeId) st.activeId = c.id;
  st.toast = { msg: t().cloned(c.name), makeActive: c.id }; st.focus = '.back'; render();
}, true);
WIDE.addEventListener('change', () => { if (st.screen === 'import') render(); });
addEventListener('resize', () => { const w = document.getElementById('rvpage'); if (w) w.querySelector('.paper').style.zoom = Math.min(1, w.clientWidth / 780).toFixed(3); });
if (ai.step === 4 && !FRAME) { openReview(); render(); }

// ---------- leaving with unsaved corrections or ticks ----------
const LV = { en: { h: 'Leave the review?', p: 'Your corrections and ticked skills will be lost. The import stays on your list until {d}.', stay: 'Keep reviewing', go: 'Leave' }, it: { h: 'Uscire dalla revisione?', p: 'Perderai le correzioni e le competenze selezionate. L’importazione resta nell’elenco fino al {d}.', stay: 'Continua la revisione', go: 'Esci' } };
const inReview = () => st.screen === 'import' && (im.list.find(y => y.id === im.view) || {}).status === 'ready';
['input', 'change'].forEach(ev => document.addEventListener(ev, e => { const d = e.target.dataset; if (d.rv || d.rk || d.rvname != null || d.rvlang != null) rv.dirty = true; }));
const baseL = { dialog, loadDraft };
loadDraft = function () { rv.dirty = false; baseL.loadDraft(); };
dialog = function () {
  if (!st.dialog || st.dialog.type !== 'leave') return baseL.dialog();
  const L = LV[st.lang], x = im.list.find(y => y.id === im.view);
  return `<div class="scrim on"></div><div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlg-h" aria-describedby="dlg-p"><h2 id="dlg-h">${esc(L.h)}</h2><p id="dlg-p">${esc(L.p.replace('{d}', day(x.until)))}</p><div class="dacts"><button class="btn" data-lv="go">${esc(L.go)}</button><button class="btn ink" data-act="dlgcancel">${esc(L.stay)}</button></div></div>`;
};
window.addEventListener('click', e => {
  if (e.target.closest('[data-lv]')) { e.stopPropagation(); rv.dirty = false; st.dialog = null; st.screen = 'list'; im.view = null; st.focus = '#imp-btn'; return render(); }
  if (e.target.closest('[data-imp="back"]') && inReview() && rv.dirty) { e.preventDefault(); e.stopPropagation(); st.dialog = { type: 'leave' }; render(); }
}, true);
window.addEventListener('beforeunload', e => { if (inReview() && rv.dirty) { e.preventDefault(); e.returnValue = ''; } });

// ---------- step 5: import below 768px. ?phone=P1|P2|P3 inside the frame ----------
const PM = ['P1', 'P2', 'P3'].includes(q.get('phone')) ? q.get('phone') : 'P1';
const PH = { en: { p2: 'This import is ready. Reviewing it needs a wider screen, so open it on a tablet or computer.', p3: 'To import a PDF or Word file, use a tablet or computer.' }, it: { p2: 'Questa importazione è pronta. Per rivederla serve uno schermo più ampio: aprila su un tablet o un computer.', p3: 'Per importare un PDF o un file Word, usa un tablet o un computer.' } };
const baseP = { reviewPage, listB };
reviewPage = function () {
  if (!(PHONE.matches && PM === 'P2')) return baseP.reviewPage();
  const x = im.list.find(y => y.id === im.view);
  return { main: `<div class="ebar"><a class="lnk back" href="#" data-imp="back">${ic('back', 'i s')}${esc(I().back)}</a></div><div class="head"><h1 id="imp-h" tabindex="-1">${esc(R().h)}</h1></div><section class="panel impp"><div class="ifile">${ic('file')}<div><b>${esc(x.file)}</b><div class="meta">${esc(fmeta(x))} · ${esc(I().until(day(x.until)))}</div></div></div><p class="msg">${ic('info', 'i s')}<span>${esc(PH[st.lang].p2)}</span></p><div class="iacts"><button class="btn" data-imp="ask" data-id="${x.id}">${esc(I().remove)}</button></div></section>` };
};
listB = function () {
  const h = baseP.listB(); if (!(PHONE.matches && PM === 'P3')) return h;
  return h.replace(/<button class="btn" id="imp-btn"[\s\S]*?<\/button>/, '').replace(/<section class="igroup"[\s\S]*?<\/section>/, '').replace('<p class="scope">', () => `<p class="phnote">${ic('info', 'i s')}${esc(PH[st.lang].p3)}</p><p class="scope">`);
};
const baseF = { render };
render = function () {
  if (ai.step !== 5) return baseF.render();
  document.documentElement.dataset.theme = st.theme;
  const u = new URL(location), src = (step, x) => { u.search = `?proto=0&step=${step}&phone=${ai.v}&lang=${st.lang}&theme=${st.theme}&role=${st.role}${x}`; return u.search; };
  const fr = (cap, s) => `<figure style="margin:0"><figcaption>${cap}</figcaption><iframe src="${s}" title="${cap}" width="390" height="780"></iframe></figure>`;
  document.getElementById('app').innerHTML = `<div class="pframe p3up">${fr('CVs list', src(3, '&set=typical'))}${fr('Upload', src(3, ai.v === 'P3' ? '&set=none' : '&imp=upload&set=none'))}${ai.v === 'P3' ? '' : fr('Review', src(4, '&v=R1'))}</div>`;
  renderSwitcher();
};
if (ai.step >= 3 && !FRAME) render();
