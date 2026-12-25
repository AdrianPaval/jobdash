// PROTOTYPE, THROWAWAY. Issue 31, P4b: CV import. Step 3: where unfinished imports sit on the CVs list, plus the import page and its states (ADR 0028).
//   L1 Own group · L2 In the list · L3 Side sheet
// ?imp=upload | reading | wait | scan | partial | timeout | cutoff | rejected | down | invalid | guest | pool opens the import page there.
// ?file=<refusal> picks what "Choose a file" does. No real file is ever opened: the button simulates one.
const IT8 = {
  en: {
    btn: 'Import from PDF or DOCX', h: 'Import a CV', back: 'All CVs', group: 'Unfinished imports', files: (n, c) => `${n} of ${c} import files stored`, sheetBtn: n => `Imports (${n})`,
    choose: 'Choose a file', limits: 'PDF or Word (.docx), up to 5 MB and 10 pages. You review everything before it becomes a CV.', sends: w => `Sends the whole document to ${w}`,
    guest: 'Demo account: anything you upload is deleted with the account, 30 days after your last visit. No CV to hand? Try a sample.', sample: 'Try a sample CV',
    tag: { reading: 'Reading…', wait: 'Waiting', ready: 'Ready to review', needs_choice: 'Needs your choice', failed: 'Failed' }, act: { reading: 'Open', wait: 'Open', ready: 'Review', needs_choice: 'Choose', failed: 'See options' },
    until: d => `Kept until ${d}`, uploaded: d => `Uploaded ${d}`, pages: n => `${n} pages`, original: 'Original file', remove: 'Remove', discard: 'Discard', cancel: 'Cancel', retry: 'Try again', useOther: p => `Use ${p} for this import`,
    delH: 'Remove this import?', delP: f => `“${f}” is deleted from our storage straight away. This can’t be undone.`, gone: f => `Removed “${f}”. The file is deleted.`,
    cap: n => `You can keep ${n} import files. Remove an import, or delete a CV made from one, to add another.`, capDemo: n => `You can keep ${n} import files in the demo. Remove an import, or delete a CV made from one, to add another.`,
    reading: 'Reading your CV… You can leave this page; we’ll keep the file.', wait: f => `Your file is saved. We read one CV at a time, and “${f}” is being read now. Stay on this page and yours starts next, or come back later to start it.`, idle: 'Your file is saved and ready to read.', startBtn: 'Start reading', idleTag: 'Not started', idleAct: 'Start',
    scan: w => `We couldn’t read text in this PDF; it looks like a scan. To import it, the whole file is sent to ${w}, including your contact details and any photo.`, send: 'Send the file',
    partial: 'Page 3 has no readable text.', partialNote: w => `Sending the whole file to ${w} includes your contact details and any photo.`, useText: 'Import the text we found', sendAll: w => `Send the whole file to ${w}`,
    fail: { timeout: o => `Reading this CV took too long. Your file is saved. Try again, or use ${o} for this import.`, cutoff: () => 'This CV is too long to import in one go. Try a shorter version.', rejected: (o, p) => `${p} couldn’t process this file. Export it again, or use ${o} for this import.` },
    refuse: { type: 'Only PDF and Word (.docx) files can be imported.', doc: 'This is an older Word format. Save it as .docx or PDF and try again.', size: 'This file is larger than 5 MB.', pages: 'This PDF has 14 pages. The limit is 10.', password: 'This file is password-protected. Remove the password and try again.', damaged: 'We couldn’t open this file. It may be damaged. Export it again and retry.', text: 'This CV has too much text to import (about 41,000 characters; the limit is 30,000). Try a shorter version.', empty: 'We couldn’t find text in this Word file. Save it as a PDF and import that.' },
    none: 'No unfinished imports.', close: 'Close',
  },
  it: {
    btn: 'Importa da PDF o DOCX', h: 'Importa un CV', back: 'Tutti i CV', group: 'Importazioni da completare', files: (n, c) => `${n} file importati su ${c}`, sheetBtn: n => `Importazioni (${n})`,
    choose: 'Scegli un file', limits: 'PDF o Word (.docx), fino a 5 MB e 10 pagine. Rivedi tutto prima che diventi un CV.', sends: w => `Invia l’intero documento a ${w}`,
    guest: 'Account demo: ciò che carichi viene eliminato con l’account, 30 giorni dopo la tua ultima visita. Non hai un CV a portata di mano? Prova un esempio.', sample: 'Prova un CV di esempio',
    tag: { reading: 'Lettura in corso…', wait: 'In attesa', ready: 'Pronta da rivedere', needs_choice: 'Serve una tua scelta', failed: 'Non riuscita' }, act: { reading: 'Apri', wait: 'Apri', ready: 'Rivedi', needs_choice: 'Scegli', failed: 'Vedi le opzioni' },
    until: d => `Conservata fino al ${d}`, uploaded: d => `Caricata il ${d}`, pages: n => `${n} pagine`, original: 'File originale', remove: 'Rimuovi', discard: 'Scarta', cancel: 'Annulla', retry: 'Riprova', useOther: p => `Usa ${p} per questa importazione`,
    delH: 'Rimuovere questa importazione?', delP: f => `“${f}” viene eliminato subito dal nostro archivio. Non si può annullare.`, gone: f => `“${f}” rimosso. Il file è stato eliminato.`,
    cap: n => `Puoi conservare ${n} file importati. Per aggiungerne un altro, rimuovi un’importazione o elimina un CV creato da un file.`, capDemo: n => `Nella demo puoi conservare ${n} file importati. Per aggiungerne un altro, rimuovi un’importazione o elimina un CV creato da un file.`,
    reading: 'Lettura del CV in corso… Puoi lasciare la pagina: il file resta salvato.', wait: f => `Il file è salvato. Leggiamo un CV alla volta e ora è il turno di “${f}”. Resta su questa pagina e il tuo partirà subito dopo, oppure torna più tardi per avviarlo.`, idle: 'Il file è salvato e pronto per la lettura.', startBtn: 'Avvia la lettura', idleTag: 'Da avviare', idleAct: 'Avvia',
    scan: w => `Non riusciamo a leggere il testo di questo PDF: sembra una scansione. Per importarlo, l’intero file viene inviato a ${w}, compresi i tuoi contatti e l’eventuale foto.`, send: 'Invia il file',
    partial: 'La pagina 3 non ha testo leggibile.', partialNote: w => `L’intero file inviato a ${w} comprende i tuoi contatti e l’eventuale foto.`, useText: 'Importa il testo trovato', sendAll: w => `Invia l’intero file a ${w}`,
    fail: { timeout: o => `La lettura del CV ha richiesto troppo tempo. Il file è salvato. Riprova, oppure usa ${o} per questa importazione.`, cutoff: () => 'Questo CV è troppo lungo per essere importato in una volta. Prova con una versione più breve.', rejected: (o, p) => `${p} non è riuscito a elaborare il file. Esportalo di nuovo, oppure usa ${o} per questa importazione.` },
    refuse: { type: 'Puoi importare solo file PDF e Word (.docx).', doc: 'È un vecchio formato Word. Salvalo come .docx o PDF e riprova.', size: 'Il file supera i 5 MB.', pages: 'Questo PDF ha 14 pagine. Il limite è 10.', password: 'Il file è protetto da password. Rimuovila e riprova.', damaged: 'Non riusciamo ad aprire il file. Potrebbe essere danneggiato. Esportalo di nuovo e riprova.', text: 'Questo CV ha troppo testo per l’importazione (circa 41.000 caratteri; il limite è 30.000). Prova con una versione più breve.', empty: 'Non abbiamo trovato testo in questo file Word. Salvalo in PDF e importa quello.' },
    none: 'Nessuna importazione da completare.', close: 'Chiudi',
  },
};
const I = () => IT8[st.lang];
const ICAP = { guest: 3, member: 20, owner: 50 };
const F = (id, file, status, x = {}) => ({ id, file, size: '184 KB', pages: 2, status, at: '2026-12-24', until: '2027-01-23', ...x });
const SETS = {
  typical: () => [F('i1', 'Alex-Rossi-CV-2024.pdf', 'ready')],
  busy: () => [F('i1', 'Alex-Rossi-CV-2024.pdf', 'reading'), F('i2', 'cv-scansione.pdf', 'needs_choice', { why: 'scan', pages: 3, size: '2.1 MB', at: '2026-12-22', until: '2027-01-21' })],
  failed: () => [F('i1', 'Curriculum Rossi.docx', 'failed', { why: 'timeout', pages: null, at: '2026-12-20', until: '2027-01-19' }), F('i2', 'Alex-Rossi-CV-2024.pdf', 'ready')],
  none: () => [],
};
const im = { set: SETS[q.get('set')] ? q.get('set') : 'busy', view: null, refused: null, capped: false, sheet: false, file: q.get('file') || 'ok' };
im.list = SETS[im.set]();
const STORED = 1; // one confirmed import: its original is kept with "Full-stack draft" and counts toward the cap (ADR 0028)
const stored = () => im.list.length + STORED;
const day = iso => new Intl.DateTimeFormat(st.lang === 'it' ? 'it-IT' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso + 'T12:00:00Z'));
const fmeta = x => [x.pages && I().pages(x.pages), x.size].filter(Boolean).join(' · ');
const itag = s => `<span class="itag s-${s}">${s === 'reading' ? '<span class="spin" aria-hidden="true"></span>' : ic({ wait: 'more', ready: 'check', needs_choice: 'info', failed: 'alert' }[s], 'i s')}${esc(s === 'wait' && !busyOne() ? I().idleTag : I().tag[s])}</span>`;
const busyOne = id => im.list.find(y => y.status === 'reading' && y.id !== id);
const count = () => `<span class="meta">${esc(I().files(stored(), ICAP[st.role]))}</span>`;
const iactions = x => `<div class="lacts"><button class="btn sm ${x.status === 'ready' ? 'ink' : ''}" data-imp="open" data-id="${x.id}" aria-label="${esc(x.status === 'wait' && !busyOne() ? I().idleAct : I().act[x.status])}: ${esc(x.file)}">${esc(x.status === 'wait' && !busyOne() ? I().idleAct : I().act[x.status])}</button><button class="btn sm" data-imp="ask" data-id="${x.id}" aria-label="${esc(I().remove)}: ${esc(x.file)}">${ic('trash', 'i s')}</button></div>`;
const irow = (x, big) => `<li class="irow2 ${big ? 'lrow' : ''}">${big ? `<div class="ithumb">${ic('file')}</div>` : ''}<div class="lmain"><div class="lt"><b>${esc(x.file)}</b>${itag(x.status)}</div><div class="meta">${esc(fmeta(x))} · ${esc(I().uploaded(day(x.at)))} · ${esc(I().until(day(x.until)))}</div></div>${iactions(x)}</li>`;
const importBtn = () => `<button class="btn" id="imp-btn" data-imp="new">${ic('upload', 'i s')}${esc(I().btn)}</button>`;
const OFF = /<span class="btn off" aria-disabled="true">[\s\S]*?<\/span><\/span>/;
const capLine = () => im.capped ? `<p class="capmsg" role="status">${ic('info', 'i s')}${esc((st.role === 'guest' ? I().capDemo : I().cap)(ICAP[st.role]))}</p>` : '';

const baseI = { listB, cvsEmpty, render, dialog, paint };
listB = function () {
  const v = ai.step === 3 ? ai.v : 'L1', sheetB = v === 'L3' ? `<button class="btn" id="imp-sheet" data-imp="sheet" aria-expanded="${im.sheet}">${esc(I().sheetBtn(im.list.length))}</button>` : '';
  let h = baseI.listB().replace(OFF, () => importBtn() + sheetB).replace('<p class="scope">', () => `${capLine()}<p class="scope">`);
  if (v === 'L1' && im.list.length) h = h.replace('<ul class="ledger">', () => `<section class="igroup" aria-labelledby="ig-h"><div class="igh"><h2 class="ph2" id="ig-h">${esc(I().group)}</h2>${count()}</div><ul>${im.list.map(x => irow(x)).join('')}</ul></section><ul class="ledger">`);
  if (v === 'L2') h = h.replace('<ul class="ledger">', () => `<ul class="ledger">${im.list.map(x => irow(x, true)).join('')}`).replace(/(<h1>[\s\S]*?<\/h1><span class="meta">[\s\S]*?)(<\/span>)/, (m, a, b) => `${a} · ${esc(I().files(stored(), ICAP[st.role]))}${b}`);
  return h;
};
cvsEmpty = () => baseI.cvsEmpty().replace(OFF, importBtn);

// ---------- the import page: upload, then one sheet per state ----------
const discI = p => `<p class="disc">${esc(I().sends(A().who[p]))} · <a class="lnk" href="#" data-ai="noop">${esc(A().privacy)}</a></p>`;
function importPage() {
  const x = im.list.find(y => y.id === im.view), T1 = I(), p = x && x.provider || ai.provider, o = other(p);
  const head = `<div class="ebar"><a class="lnk back" href="#" data-imp="back">${ic('back', 'i s')}${esc(T1.back)}</a></div><div class="head"><h1 id="imp-h" tabindex="-1">${esc(T1.h)}</h1>${count()}</div>`;
  if (!x) return `${head}${capLine()}<section class="panel impp"><p class="impl">${esc(T1.limits)}</p>
      ${im.refused ? `<p class="msg" id="imp-err" role="alert">${ic('alert', 'i s')}<span>${esc(T1.refuse[im.refused])}</span></p>` : ''}
      <button class="btn ink" id="imp-choose" data-imp="choose" ${im.refused ? 'aria-describedby="imp-err"' : ''}>${ic('upload', 'i s')}${esc(T1.choose)}</button>${discI(p)}
      ${st.role === 'guest' ? `<div class="guestn"><p>${esc(T1.guest)}</p><button class="btn sm" data-imp="sample">${ic('file', 'i s')}${esc(T1.sample)}</button></div>` : ''}</section>`;
  const file = `<div class="ifile">${ic('file')}<div><b>${esc(x.file)}</b><div class="meta">${esc(fmeta(x))} · ${esc(T1.until(day(x.until)))}</div></div></div>`;
  const b = (act, label, extra = '') => `<button class="btn" data-imp="${act}" data-id="${x.id}" ${extra}>${esc(label)}</button>`, msg = m => `<p class="msg">${ic('info', 'i s')}<span>${esc(m)}</span></p>`;
  const rm = b('ask', x.status === 'needs_choice' ? T1.cancel : T1.remove);
  let body;
  if (x.status === 'reading') body = `<p class="msg" role="status"><span class="spin" aria-hidden="true"></span><span>${esc(T1.reading)}</span></p>`;
  else if (x.status === 'wait') body = busyOne() ? `${msg(T1.wait(busyOne().file))}<div class="iacts">${rm}</div>` : `${msg(T1.idle)}<div class="iacts">${b('go', T1.startBtn)}${rm}</div>${discI(p)}`;
  else if (x.status === 'needs_choice' && x.why === 'partial') body = `${msg(T1.partial)}<div class="iacts">${b('go', T1.useText)}${b('go', T1.sendAll(A().who[p]))}${rm}</div><p class="disc">${esc(T1.partialNote(A().who[p]))}</p>`;
  else if (x.status === 'needs_choice') body = `${msg(T1.scan(A().who[p]))}<div class="iacts">${b('go', T1.send)}${rm}</div>`;
  else { // failed
    const own = T1.fail[x.why], text = own ? own(A().short[o], A().short[p]) : errText({ err: x.why, provider: p }), both = ['timeout', 'down', 'invalid'].includes(x.why), sw = both && x.why !== 'invalid' || x.why === 'rejected';
    const limit = ['guest', 'member', 'days30', 'pool', 'global', 'rate'].includes(x.why);
    body = `${msg(text)}<div class="iacts">${both || limit ? b('go', T1.retry) : ''}${sw ? b('go', T1.useOther(A().short[o]), `data-p="${o}"`) : ''}${rm}</div>${sw ? `<p class="disc">${esc(x.whole ? T1.partialNote(A().who[o]) : T1.sends(A().who[o]))}</p>` : ''}`;
  }
  return `${head}<section class="panel impp" aria-busy="${x.status === 'reading'}">${file}${body}</section>`;
}
function start(id, p) {
  const x = im.list.find(y => y.id === id), busy = im.list.find(y => y.status === 'reading' && y.id !== id);
  x.provider = p || x.provider || ai.provider; x.status = busy ? 'wait' : 'reading'; if (im.view === id) st.focus = '#imp-h'; say(busy ? I().wait(busy.file) : I().reading); render();
  if (busy) return;
  setTimeout(() => { if (x.status !== 'reading') return; x.status = 'ready'; const w = st.screen === 'import' && im.list.find(y => y.id === im.view && y.status === 'wait'); if (w) return start(w.id); /* only an open page can start the next one: there is no background job */ say(`${I().tag.ready}: ${x.file}`); if (st.screen === 'import' || st.screen === 'list') render(); }, 2600);
}
function upload(file, status, why) { const x = F('i' + M.newId(), file, status, { why }); im.list.unshift(x); im.view = x.id; im.refused = null; if (status === 'reading') return start(x.id); st.focus = '#imp-h'; render(); }
const full = () => stored() >= ICAP[st.role];

render = function () {
  if (st.screen !== 'import') return baseI.render();
  document.documentElement.lang = st.lang; document.documentElement.dataset.theme = st.theme; paint(importPage(), false, '');
};
paint = function (page, plane, extra) {
  if (st.screen === 'list' && ai.step === 3 && ai.v === 'L3' && im.sheet) extra = `<div class="scrim on" data-imp="sheet"></div><aside class="pplane isheet" role="dialog" aria-modal="true" aria-labelledby="is-h"><div class="pph"><h2 class="ph2" id="is-h" style="margin:0">${esc(I().group)}</h2>${count()}<button class="ib" id="is-x" style="margin-left:auto" data-imp="sheet" aria-label="${esc(I().close)}">${ic('x', 'i s')}</button></div>${im.list.length ? `<ul class="shl">${im.list.map(x => irow(x)).join('')}</ul>` : `<p class="meta" style="padding:18px">${esc(I().none)}</p>`}</aside>`;
  baseI.paint(page, plane, extra);
  const r = document.querySelector('.ledger a.rt[data-id="cv_fs"]'); // a CV made from an import offers its original
  if (r) r.closest('.lmain').insertAdjacentHTML('beforeend', `<div class="meta">${esc(I().original)}: <a class="lnk" href="#" data-ai="noop">Rossi-fullstack.docx</a></div>`);
};
dialog = function () {
  if (!st.dialog || st.dialog.type !== 'impdel') return baseI.dialog();
  const x = im.list.find(y => y.id === st.dialog.id);
  return `<div class="scrim on"></div><div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlg-h" aria-describedby="dlg-p"><h2 id="dlg-h">${esc(I().delH)}</h2><p id="dlg-p">${esc(I().delP(x.file))}</p><div class="dacts"><button class="btn" data-act="dlgcancel">${esc(I().cancel)}</button><button class="btn ink" data-imp="remove" data-id="${x.id}">${ic('trash', 'i s')}${esc(I().remove)}</button></div></div>`;
};
window.extraSw = sel => ai.step === 4 ? revSw(sel) : ai.step !== 3 ? '' : sel('iset', 'Imports on the list', Object.keys(SETS).map(k => [k, `imports: ${k}`]), im.set)
  + sel('ifile', 'What Choose a file does', ['ok', 'scan', 'partial', ...Object.keys(IT8.en.refuse)].map(k => [k, `file: ${k}`]), im.file)
  + sel('istate', 'Open the import page in a state', ['', 'upload', 'reading', 'wait', 'idle', 'scan', 'partial', 'timeout', 'cutoff', 'rejected', 'down', 'invalid', 'guest', 'days30', 'pool'].map(k => [k, k ? `page: ${k}` : 'page: list']), '');
function jump(k) {
  im.refused = null; im.capped = false;
  if (!k) { st.screen = 'list'; return; }
  st.screen = 'import'; im.view = null; if (k === 'upload') return;
  const s = { reading: 'reading', wait: 'wait', idle: 'wait', scan: 'needs_choice', partial: 'needs_choice' }[k] || 'failed';
  im.list = [F('j1', 'Alex-Rossi-CV-2024.pdf', s, { why: k, pages: 4 })]; if (k === 'wait') im.list.push(F('j2', 'Curriculum Rossi.docx', 'reading', { pages: null })); im.view = 'j1'; if (k === 'wait') { const o = im.list[1]; o.status = 'wait'; start('j2'); }
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-imp]'); if (!el) return; e.stopPropagation(); if (el.tagName === 'A') e.preventDefault();
  const id = el.dataset.id;
  switch (el.dataset.imp) {
    case 'new': if (full()) { im.capped = true; break; } st.screen = 'import'; im.view = null; im.refused = null; im.capped = false; st.focus = '#imp-h'; break;
    case 'back': st.screen = 'list'; im.view = null; st.focus = '#imp-btn'; break;
    case 'choose': if (full()) { im.capped = true; break; } if (IT8.en.refuse[im.file]) { im.refused = im.file; st.focus = '#imp-choose'; break; } return upload(im.file === 'ok' ? 'Alex-Rossi-CV-2025.pdf' : 'cv-scansione.pdf', im.file === 'ok' ? 'reading' : 'needs_choice', im.file);
    case 'sample': if (full()) { im.capped = true; break; } return upload(st.lang === 'it' ? 'CV-di-esempio.pdf' : 'Sample-CV.pdf', 'reading');
    case 'open': { const x = im.list.find(y => y.id === id); if (x.status === 'ready') loadDraft(); st.screen = 'import'; im.view = id; im.sheet = false; st.focus = '#imp-h'; break; }
    case 'go': return start(id, el.dataset.p);
    case 'ask': st.dialog = { type: 'impdel', id }; break;
    case 'remove': { const x = im.list.find(y => y.id === id); im.list = im.list.filter(y => y !== x); st.dialog = null; st.screen = 'list'; im.view = null; im.capped = false; ai.undo = null; st.toast = { msg: I().gone(x.file) }; st.focus = im.sheet ? '#is-x' : '#imp-btn'; break; }
    case 'sheet': im.sheet = !im.sheet; st.focus = im.sheet ? '#is-x' : '#imp-sheet'; break;
  }
  render();
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && im.sheet && !st.dialog) { im.sheet = false; st.focus = '#imp-sheet'; e.stopPropagation(); render(); } }, true);
document.addEventListener('change', e => {
  const k = e.target.dataset.aipr;
  if (k === 'iset') { im.set = e.target.value; im.list = SETS[im.set](); im.capped = false; st.screen = 'list'; render(); }
  if (k === 'ifile') im.file = e.target.value;
  if (k === 'istate') { jump(e.target.value); render(); }
  if (k === 'step') { st.screen = ai.step === 3 ? 'list' : 'editor'; st.sel = ai.step === 3 ? null : { kind: 'entry', section: 'experience', id: 'e1a9k2' }; render(); }
});
if (ai.step === 3 && !FRAME) { st.screen = 'list'; st.sel = null; if (q.get('imp')) jump(q.get('imp')); render(); }
