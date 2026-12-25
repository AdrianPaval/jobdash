// PROTOTYPE, THROWAWAY. "Prototype the AI features UI" (issue 31). Patches the CV builder prototype's render functions.
// ?step=N picks the question, ?v=X the variant (◀ ▶ or ← →).
//   1 improve   A Stack · B One by one · C Side by side     how the suggestions sit in the entry tray
//   2 accept    U1 Toast · U2 Receipt                       how an accepted suggestion confirms and undoes
//   3 imports   L1 Own group · L2 In the list · L3 Side sheet    where unfinished imports sit (ai-import.js)
//   4 review    R1 Page and checklist · R2 Section by section · R3 Three steps    the import review (ai-review.js)
//   5 phone     P1 All of it · P2 Upload only · P3 Not on phone    import below 768px, shown in a 390px frame
//   6 translate T1 Proposed page · T2 Side sheet            where a translation is reviewed (ai-translate.js)
//   7 tailor    J1 All in the plane · J2 In each entry        where a job's suggestions are answered (ai-tailor.js)
//   8 market    M1 Own panel · M2 Inside the card             where the market review sits (ai-market.js)
// Also: ?ai=ready|loading|none|allwithheld|down|invalid|rate|guest|member|days30|pool|global opens the panel in that state,
//   ?seen=0 shows the first-use notice, ?skills=1 opens Suggest skills, ?sel=e1a9k2|e7f3m1|p5t2c9|summary, ?cv=cv_itx (Italian text).
// MOCKED: a "request" is a timer. State is in memory only.
const STEPS = {
  1: { name: 'Improve', v: [['A', 'Stack'], ['B', 'One by one'], ['C', 'Side by side']] },
  2: { name: 'Accept', v: [['U1', 'Toast'], ['U2', 'Receipt']] },
  3: { name: 'Imports list', v: [['L1', 'Own group'], ['L2', 'In the list'], ['L3', 'Side sheet']] },
  4: { name: 'Import review', v: [['R1', 'Page and checklist'], ['R2', 'Section by section'], ['R3', 'Three steps']] },
  5: { name: 'Import on phone', v: [['P1', 'All of it'], ['P2', 'Upload only'], ['P3', 'Not on phone']] },
  6: { name: 'Translate', v: [['T1', 'Proposed page'], ['T2', 'Side sheet']] },
  7: { name: 'Tailor', v: [['J1', 'All in the plane'], ['J2', 'In each entry']] },
  8: { name: 'Market review', v: [['M1', 'Own panel'], ['M2', 'Inside the card']] },
};
const PICKED = { layout: "A", undo: "U2" }; // owner's picks, 2026-12-24
const STATES = ['ready', 'loading', 'none', 'allwithheld', 'down', 'invalid', 'rate', 'guest', 'member', 'days30', 'pool', 'global'];
const ai = {
  step: STEPS[q.get('step')] ? +q.get('step') : 1, v: null, provider: q.get('p') === 'openai' ? 'openai' : 'claude', seen: q.get('seen') !== '0', left: 55,
  next: STATES.includes(q.get('ai')) ? q.get('ai') : 'ready', res: {}, open: {}, pop: null, cur: 0, undo: null,
};
ai.v = STEPS[ai.step].v.some(x => x[0] === q.get('v')) ? q.get('v') : STEPS[ai.step].v[0][0];
const layout = () => ai.step === 1 ? ai.v : PICKED.layout;
const undoMode = () => ai.step === 2 ? ai.v : PICKED.undo;
const A = () => AIT[st.lang];
const other = p => p === 'claude' ? 'openai' : 'claude';
const MODEL = { entry: { claude: 'Claude Sonnet 5.6', openai: 'GPT-6.2 Sol' }, skills: { claude: 'Claude Haiku 5.5', openai: 'GPT-6 Luna' } };
const say = m => { const el = document.getElementById('ailive'); el.textContent = ''; setTimeout(() => { el.textContent = m; }, 30); };
const clock = () => new Date().toLocaleTimeString(st.lang === 'it' ? 'it-IT' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });
const RESET = '01:00'; // UTC midnight in Europe/Rome, winter
const errText = r => A().err[r.err].replace('{time}', RESET).replace('{date}', st.lang === 'it' ? '3 gen 2027' : '3 Jan 2027').replace('{p}', A().short[r.provider]).replace('{o}', A().short[other(r.provider)]);

// ---------- results: one per CV + target ("summary", an entry id, or "skills") ----------
const keyOf = target => `${st.cvId}:${target}`;
const kindOf = target => ['skills', 'tailor', 'market'].includes(target) ? target : target === 'summary' ? 'summary' : 'entry';
const findEntry = id => { for (const s of ['experience', 'projects']) { const e = cv().content[s].find(x => x.id === id); if (e) return { sec: s, e }; } return null; };
function proposalsFor(target) {
  const L = cv().language;
  if (target === 'skills') return (AIMOCK.SKILLS[L] || []).filter(s => { const f = findEntry(s.entryId); return f && !f.e.skillIds.includes(s.skillId); }).map((p, i) => ({ ...p, id: 's' + i, state: 'open' }));
  return (AIMOCK.PROPS[`${L}:${target}`] || []).map((p, i) => ({ ...p, id: 'p' + i, target, state: 'open' }));
}
function settle(target, state, provider) {
  const r = { status: 'ready', provider, model: MODEL[target === 'skills' ? 'skills' : 'entry'][provider], at: clock(), props: [], withheld: 0 };
  if (state === 'ready') { r.props = proposalsFor(target); r.withheld = target === 'e1a9k2' ? 1 : 0; }
  else if (state === 'allwithheld') r.withheld = 2;
  else if (state !== 'none') Object.assign(r, { status: 'error', err: state });
  return r;
}
function request(target, provider) {
  const k = keyOf(target); ai.pop = null; ai.cur = 0; ai.open[k] = true;
  if (!ai.seen) { ai.res[k] = { status: 'notice', provider }; st.focus = `#aih-${target}`; return render(); }
  const local = ['guest', 'member', 'days30', 'pool', 'global', 'rate'].includes(ai.next); // refused by our own check, no call made
  if (local) { ai.res[k] = settle(target, ai.next, provider); st.focus = `#aih-${target}`; say(errText(ai.res[k])); return render(); }
  ai.res[k] = { status: 'loading', provider }; st.focus = `#aih-${target}`; say(A().loading[kindOf(target)]); render();
  if (ai.next === 'loading') return;
  const cvAt = st.cvId;
  setTimeout(() => {
    ai.res[k] = settle(target, ai.next, provider); if (ai.next !== 'down') ai.left = Math.max(0, ai.left - (target === 'skills' ? 1 : 9));
    // Focus stays wherever the user is. If it's still on the panel heading, it stays there and Tab goes to the first suggestion.
    if (document.activeElement && document.activeElement.id === `aih-${target}`) st.focus = `#aih-${target}`;
    const r = ai.res[k]; say(r.status === 'error' ? errText(r) : r.props.length ? A().arrived(r.props.length, r.withheld) : r.withheld ? A().withheld(r.withheld) : A().none);
    if (st.cvId === cvAt) render();
  }, 1700);
}

// ---------- accepting is an ordinary edit ----------
const hlList = p => findEntry(p.target).e.highlights;
const pathOf = p => { if (p.path) return p.path; const f = findEntry(p.target); if (p.field) return `${f.sec}.${p.target}.${p.field}`; const i = hlList(p).indexOf(p.state === 'accepted' ? p.text : p.now); return i < 0 ? null : `${f.sec}.${p.target}.highlights.${i}`; };
const nowText = p => p.hl ? (p.op === 'add' || hlList(p).includes(p.now) ? p.now : undefined) : getPath(cv(), pathOf(p)) ?? null;
const isStale = p => p.state === 'open' && p.skillId == null && nowText(p) !== p.now;
const canUndo = p => p.skillId != null || p.state === 'dismissed' ? true : p.op === 'remove' ? true : p.hl ? hlList(p).includes(p.text) : getPath(cv(), pathOf(p)) === p.text;
function opLabel(p) {
  const o = A().op; if (p.hl) { if (p.op === 'add') return o.add; const i = p.at ?? hlList(p).indexOf(p.now); return (p.op === 'remove' ? o.remove : o.replaceHl)(i + 1); }
  return p.path === 'summary' ? o.summary : p.path ? o.headline : p.now ? o.description : o.addDescription;
}
function apply(p) {
  const c = cv();
  if (p.skillId != null) { p.wasOn = c.skills.some(s => s.skillId === p.skillId); addSkill(p.skillId, `tag:${p.sec}:${p.entryId}`); return; }
  if (p.hl) { const l = hlList(p); p.at = p.op === 'add' ? l.length : l.indexOf(p.now); if (p.op === 'add') l.push(p.text); else if (p.op === 'remove') l.splice(p.at, 1); else l[p.at] = p.text; }
  else setPath(c, pathOf(p), p.text);
  touch(c);
}
function revert(p) {
  const c = cv();
  if (p.skillId != null) { if (p.wasOn) untag(p.sec, p.entryId, p.skillId); else removeSkill(p.skillId); return; }
  if (p.hl) { const l = hlList(p); if (p.op === 'remove') l.splice(p.at, 0, p.now); else if (p.op === 'add') l.splice(l.indexOf(p.text), 1); else l[l.indexOf(p.text)] = p.now; }
  else setPath(c, pathOf(p), p.now);
  touch(c);
}
function answer(target, id, state) {
  const r = ai.res[keyOf(target)], p = r.props.find(x => x.id === id), before = r.props.filter(x => x.state === 'open').indexOf(p);
  p.label = p.skillId != null ? skillName(p.skillId) : opLabel(p);
  if (state === 'accepted') { apply(p); saveNow(); }
  p.state = state;
  const open = r.props.filter(x => x.state === 'open'); ai.cur = Math.min(ai.cur, Math.max(0, open.length - 1));
  const nxt = open[Math.min(before, open.length - 1)];
  st.focus = nxt ? `#ac-${target}-${nxt.id}` : `#aih-${target}`;
  if (undoMode() === 'U1') { st.toast = { msg: `${A()[state]}: ${p.label}.` }; ai.undo = { target, id }; }
  st.live = ''; say(`${A()[state]}. ${A().left(open.length)}`); render();
}
// An accept is a finished edit: save at once, without the 700ms pause typing gets.
function saveNow() { st.saveState = "saving"; paintSave(); clearTimeout(saveTimer); saveTimer = setTimeout(() => { st.saveState = "saved"; st.savedAt = clock(); paintSave(); }, 150); }
function undoIt(target, id) {
  const p = ai.res[keyOf(target)].props.find(x => x.id === id);
  if (p.state === 'accepted') { revert(p); markSaving(); }
  p.state = 'open'; ai.undo = null; st.toast = null; ai.open[keyOf(target)] = true;
  st.focus = `#ac-${target}-${id}`; say(A().undone); render();
}

// ---------- pieces ----------
const disclosure = (target, p, once) => `<p class="disc" id="disc-${target}">${esc(A().sends[kindOf(target)](A().who[p]))}${once ? esc(A().once) : ''} · <a class="lnk" href="#" data-ai="noop">${esc(A().privacy)}</a></p>`;
function hook(target) {
  const r = ai.res[keyOf(target)], n = r && r.status === 'ready' ? r.props.filter(p => p.state === 'open').length : 0;
  if (ai.open[keyOf(target)]) return '';
  if (n) return `<span class="aihook"><button class="btn sm" id="hook-${target}" data-ai="reopen" data-t="${target}">${ic('sparkle', 'i s')}${esc(A().reopen(n))}</button></span>`;
  return `<span class="aihook"><button class="btn sm" id="hook-${target}" data-ai="ask" data-t="${target}" aria-describedby="disc-${target}">${ic('sparkle', 'i s')}${esc(target === 'skills' ? A().suggest : target === 'summary' ? A().improveTop : A().improve)}</button>${disclosure(target, ai.provider)}</span>`;
}
function chip(target) {
  const on = ai.pop === target, capped = (ai.res[keyOf(target)] || {}).err === 'guest' || (ai.res[keyOf(target)] || {}).err === 'member';
  return `<span class="popw"><button class="chipb" id="chip-${target}" data-ai="chip" data-t="${target}" aria-expanded="${on}" aria-controls="pop-${target}" aria-label="${esc(A().chip(A().short[ai.provider]))}">${esc(A().short[ai.provider])}${ic('down', 'i s')}</button>
    ${on ? `<div class="aipop" id="pop-${target}"><fieldset><legend>${esc(A().popH)}</legend>${['claude', 'openai'].map(p => `<label><input type="radio" id="prov-${p}" name="prov" value="${p}" data-aiprov ${ai.provider === p ? 'checked' : ''}>${esc(A().short[p])}</label>`).join('')}</fieldset>
      <p><b>${esc(A().popLeft(capped ? 0 : ai.left))}</b>${esc(A().popReset(RESET))}</p><p>${esc(A().popNote)}</p></div>` : ''}</span>`;
}
// Word diff (LCS): grey strike for what goes, blue wash + weight for what comes. Screen readers hear the full "now" and "suggested" texts.
function diff(a, b) {
  const x = a.split(/(\s+)/), y = b.split(/(\s+)/), n = x.length, m = y.length, d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = x[i] === y[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  const out = []; let i = 0, j = 0; const put = (k, s) => { const l = out[out.length - 1]; if (l && l[0] === k) l[1] += s; else out.push([k, s]); };
  while (i < n || j < m) { if (i < n && j < m && x[i] === y[j]) { put('=', x[i]); i++; j++; } else if (i < n && (j >= m || d[i + 1][j] >= d[i][j + 1])) put('-', x[i++]); else put('+', y[j++]); }
  // A lone space between two changes belongs to both sides; merging it keeps the diff readable.
  const segs = []; let del = '', ins = '';
  const flush = () => { if (del.trim()) segs.push(`<del>${esc(del.trim())}</del> `); if (ins.trim()) segs.push(`<ins>${esc(ins.trim())}</ins> `); del = ins = ''; };
  out.forEach(([k, s], ix) => { if (k === '-') del += s; else if (k === '+') ins += s; else if (!s.trim() && (del || ins) && out[ix + 1]) { del += s; ins += s; } else { flush(); segs.push(esc(s.replace(/^\s+/, ''))); } });
  flush(); return segs.join('');
}
const srBoth = p => `<span class="sr">${p.now ? `${esc(A().now)}: ${esc(p.now)} ` : ''}${p.text ? `${esc(A().next)}: ${esc(p.text)}` : ''}</span>`;
// A word diff only reads well for small edits. When under 60% of the words survive in order (a reordered sentence), show old then new whole.
const small = p => { const x = p.now.split(/\s+/), y = p.text.split(/\s+/), d = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1)); for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) d[i][j] = x[i] === y[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]); return d[0][0] / Math.max(x.length, y.length) >= .6; };
const inline = p => p.now && p.text && !small(p) ? `<del class="whole">${esc(p.now)}</del>${esc(p.text)}` : p.op === 'remove' ? `<del>${esc(p.now)}</del>` : !p.now ? `<ins>${esc(p.text)}</ins>` : diff(p.now, p.text);
const acts = (target, p, ink) => isStale(p) ? `<div class="pact"><button class="btn sm" id="ac-${target}-${p.id}" data-ai="no" data-t="${target}" data-id="${p.id}">${esc(A().dismiss)}</button></div>`
  : `<div class="pact"><button class="btn sm ${ink ? 'ink' : ''}" id="ac-${target}-${p.id}" data-ai="yes" data-t="${target}" data-id="${p.id}" aria-label="${esc(A().accept)}: ${esc(opLabel(p))}">${ic('check', 'i s')}${esc(A().accept)}</button><button class="btn sm ghost" data-ai="no" data-t="${target}" data-id="${p.id}" aria-label="${esc(A().dismiss)}: ${esc(opLabel(p))}">${esc(A().dismiss)}</button></div>`;
const receipt = (target, p) => `<span class="rcpt">${ic(p.state === 'accepted' ? 'check' : 'x', 'i s')}<b>${esc(A()[p.state])}</b>${esc(p.label)}${canUndo(p) ? ` <button class="lnk" data-ai="undo" data-t="${target}" data-id="${p.id}" aria-label="${esc(A().undo)}: ${esc(p.label)}">${esc(A().undo)}</button>` : ` · ${esc(A().edited)}`}</span>`;
const why = p => `<p class="why">${esc(isStale(p) ? A().stale : p.reason[st.lang])}</p>`;

function body(target, r) {
  const shown = r.props.filter(p => p.state === 'open' || (undoMode() === 'U2' && p.fresh !== false)), open = r.props.filter(p => p.state === 'open');
  if (!r.props.length) return r.withheld ? '' : `<div class="aib"><p>${esc(A().none)}</p></div>`;
  if (!shown.length) return `<div class="aib"><p>${esc(A().done)}</p></div>`;
  if (target === 'skills') return `<ul class="sks">${shown.map(p => {
    if (p.state !== 'open') return `<li>${receipt(target, p)}</li>`;
    const f = findEntry(p.entryId), title = f.e.organisation || f.e.name, on = cv().skills.some(s => s.skillId === p.skillId), d = demandOf(cv(), p.skillId), nm = skillName(p.skillId);
    return `<li><div class="r1"><b>${esc(nm)}</b>${d ? `<span class="meta">${esc(t().askedIn(pct(d.asked)))}</span>` : ''}<div class="pact"><button class="btn sm" id="ac-skills-${p.id}" data-ai="yes" data-t="skills" data-id="${p.id}" aria-label="${esc(on ? A().tagIt : A().addSkill)} ${esc(nm)}">${ic(on ? 'check' : 'plus', 'i s')}${esc(on ? A().tagIt : A().addSkill)}</button><button class="btn sm ghost" data-ai="no" data-t="skills" data-id="${p.id}" aria-label="${esc(A().dismiss)} ${esc(nm)}">${esc(A().dismiss)}</button></div></div>
      <q lang="${cv().language}">${esc(p.evidence)}</q><p class="meta">${esc(on ? A().tagNote(title) : A().addNote(title))}</p></li>`;
  }).join('')}</ul><p class="aiw">${ic('info', 'i s')}<span>${AIMOCK.SKILLS.unresolved.length ? esc(A().unresolved(AIMOCK.SKILLS.unresolved.map(x => `“${x}”`).join(', '))) + ' ' : ''}${esc(A().yearsNote)}</span></p>`;
  const L = cv().language;
  if (layout() === 'B') {
    if (!open.length) return `<div class="aib"><p>${esc(A().done)}</p></div>`;
    const p = open[ai.cur], i = ai.cur;
    return `<div class="one"><div style="display:flex;align-items:center"><p class="pop1" style="margin:0">${esc(opLabel(p))}</p><span class="step"><button class="arr" id="st-prev" data-ai="cur" data-d="-1" ${i ? '' : 'disabled'} aria-label="${esc(A().prev)}">${ic('up', 'i s')}</button><span class="meta">${esc(A().of(i + 1, open.length))}</span><button class="arr" id="st-next" data-ai="cur" data-d="1" ${i < open.length - 1 ? '' : 'disabled'} aria-label="${esc(A().nextBtn)}">${ic('down', 'i s')}</button></span></div>
      <dl><dt>${esc(A().now)}</dt><dd class="meta" style="font-size:14.5px" lang="${L}">${p.now ? esc(p.now) : esc(A().empty)}</dd><dt>${esc(A().next)}</dt><dd><p class="ptx" lang="${L}">${p.text ? esc(p.text) : `<del>${esc(p.now)}</del>`}</p>${why(p)}</dd></dl>${acts(target, p, true)}</div>`;
  }
  if (layout() === 'C') return `<table class="sbs"><thead><tr><th scope="col">${esc(A().now)}</th><th scope="col">${esc(A().next)}</th><th><span class="sr">${esc(t().colActions)}</span></th></tr></thead><tbody>${shown.map(p => p.state !== 'open' ? `<tr><td colspan="3">${receipt(target, p)}</td></tr>`
    : `<tr data-prop="${p.id}"><td><p class="pop1">${esc(opLabel(p))}</p><span lang="${L}">${p.now ? esc(p.now) : esc(A().empty)}</span></td><td><span lang="${L}">${p.text ? esc(p.text) : `<del>${esc(p.now)}</del>`}</span>${why(p)}</td><td>${acts(target, p)}</td></tr>`).join('')}</tbody></table>`;
  return `<ul class="pc">${shown.map(p => p.state !== 'open' ? `<li class="done">${receipt(target, p)}</li>` : `<li data-prop="${p.id}"><div><p class="pop1">${esc(opLabel(p))}</p><p class="ptx" lang="${L}"><span aria-hidden="true">${inline(p)}</span>${srBoth(p)}</p>${why(p)}</div>${acts(target, p)}</li>`).join('')}</ul>`;
}
function panel(target) {
  const k = keyOf(target), r = ai.res[k]; if (!r || !ai.open[k]) return '';
  const T1 = A(), H = (s, extra = '') => `<div class="aih"><h3 id="aih-${target}" tabindex="-1">${s}</h3>${extra}<span class="sp"></span>${r.status === 'notice' ? '' : chip(target)}<button class="ib" data-ai="close" data-t="${target}" aria-label="${esc(T1.close)}">${ic('x', 'i s')}</button></div>`;
  const wrap = h => `<section class="ai v${layout()}" id="ai-${target}" aria-labelledby="aih-${target}" ${r.status === 'loading' ? 'aria-busy="true"' : ''}>${h}</section>`;
  if (r.status === 'notice') return wrap(`${H(esc(T1.noticeH))}<div class="aib"><ul>${T1.notice.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${disclosure(target, r.provider)}<div class="acts"><button class="btn sm ink" data-ai="gotit" data-t="${target}">${esc(T1.gotIt)}</button><button class="btn sm" data-ai="close" data-t="${target}">${esc(T1.cancel)}</button></div></div>`);
  const title = esc(target === 'skills' ? T1.titleSk : T1.title);
  if (r.status === 'loading') return wrap(`${H(title)}<div class="aib"><p class="msg"><span class="spin" aria-hidden="true"></span>${esc(T1.loading[kindOf(target)])}</p><p class="meta">${esc(T1.loadSub)}</p></div>`);
  if (r.status === 'error') {
    const e = r.err, retry = ['down', 'invalid', 'rate'].includes(e);
    return wrap(`${H(title)}<div class="aib"><p class="msg">${ic('info', 'i s')}<span>${esc(errText(r))}</span></p>${retry ? `<div class="acts"><button class="btn sm" data-ai="ask" data-t="${target}" data-p="${r.provider}">${esc(T1.retry)}</button>${e === 'down' ? `<button class="btn sm" data-ai="ask" data-t="${target}" data-p="${other(r.provider)}" aria-describedby="disc-${target}">${esc(T1.useOther(T1.short[other(r.provider)]))}</button>` : ''}</div>` : ''}${e === 'down' ? disclosure(target, other(r.provider), true) : retry ? disclosure(target, r.provider) : ''}</div>`);
  }
  const n = s => r.props.filter(p => p.state === s).length;
  return wrap(`${H(title, `<span class="meta">${r.props.length ? esc(T1.counts(n('open'), n('accepted'), n('dismissed'))) : ''}</span>`)}${body(target, r)}
    ${r.withheld ? `<p class="aiw">${ic('eye', 'i s')}<span>${esc(T1.withheld(r.withheld))}</span></p>` : ''}
    <div class="aif"><span class="meta">${esc(r.model)} · ${esc(r.at)}</span><span style="flex:1"></span><button class="btn sm" data-ai="ask" data-t="${target}" aria-describedby="disc-${target}">${esc(T1.regen)}</button>${disclosure(target, ai.provider)}</div>`);
}

// ---------- patches over the CV builder prototype ----------
const base = { paperEntry, skillListNarrow, pin, toast, paint };
const LATER = /<span class="later">[\s\S]*?<\/span>/;
paperEntry = function (sec, e, mode) {
  const h = base.paperEntry(sec, e, mode); if (STATIC || mode !== 'tray' || !isSel(e.id)) return h;
  const can = sec === 'experience' || sec === 'projects';
  return h.replace(/<span class="later">[\s\S]*?<\/span><\/div>/, () => can ? `${hook(e.id)}</div>${panel(e.id)}` : '</div>');
};
// Headline and profile have no entry, so the profile gets the same tray with only the AI hook in it.
pin = function (path, ...a) {
  const h = base.pin(path, ...a); if (STATIC || path !== 'summary') return h;
  const sel = isSel('summary');
  return `<div class="pent ${sel ? 'sel' : ''}" data-entry="summary" data-sec="summary" data-act="select" data-kind="entry">${h}${sel ? `<div class="tray"><div class="trayh">${hook('summary')}</div>${panel('summary')}</div>` : ''}</div>`;
};
skillListNarrow = function () { return base.skillListNarrow().replace(/<span class="later">[\s\S]*?<\/span><\/div>/, () => `${hook('skills')}</div>${panel('skills')}`); };
toast = function () { const h = base.toast(); return ai.undo && st.toast && !st.toast.undo ? h.replace('<button class="ib"', () => `<button class="lnk" data-ai="undo" data-t="${ai.undo.target}" data-id="${ai.undo.id}">${esc(A().undo)}</button><button class="ib"`) : h; };
paint = function (...a) { base.paint(...a); if (layout() === 'B') mark(); };
// Which line on the page a suggestion is about (B: the current one; A and C: the hovered or focused one).
function mark(id) {
  document.querySelectorAll('.tgt').forEach(x => x.classList.remove('tgt'));
  const sel = st.sel && st.sel.id, r = sel && ai.res[keyOf(sel)]; if (!r || r.status !== 'ready' || !ai.open[keyOf(sel)]) return;
  const p = id ? r.props.find(x => x.id === id) : r.props.filter(x => x.state === 'open')[ai.cur];
  if (p && p.state === 'open' && p.op !== 'add') document.getElementById(fid(pathOf(p) || 'x'))?.classList.add('tgt');
}
['mouseover', 'focusin'].forEach(ev => document.addEventListener(ev, e => { if (layout() === 'B') return; const li = e.target.closest && e.target.closest('[data-prop]'); mark(li ? li.dataset.prop : '-'); }));

syncUrl = function () { const u = new URL(location); u.search = ''; Object.entries({ step: ai.step, v: ai.v, screen: st.screen, cv: st.cvId, lang: st.lang, theme: st.theme, role: st.role }).forEach(([k, v]) => u.searchParams.set(k, v)); history.replaceState(null, '', u); };
setVariant = function (d) { const V = STEPS[ai.step].v, i = V.findIndex(x => x[0] === ai.v); ai.v = V[(i + d + V.length) % V.length][0]; ai.cur = 0; syncUrl(); render(); };
renderSwitcher = function () {
  const V = STEPS[ai.step].v, i = V.findIndex(x => x[0] === ai.v), sel = (id, label, opts, cur) => `<select data-aipr="${id}" aria-label="${label}">${opts.map(([k, l]) => `<option value="${k}" ${String(k) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  document.getElementById('proto').innerHTML = `<button data-sw="-1" aria-label="Previous variant">◀</button><span class="lbl">${V[i][0]} · ${V[i][1]}</span><button data-sw="1" aria-label="Next variant">▶</button>
    ${sel('step', 'Step', Object.entries(STEPS).map(([k, s]) => [k, `${k} ${s.name}`]), ai.step)}${sel('next', 'What the mock AI answers', STATES.map(s => [s, `AI: ${s}`]), ai.next)}
    ${sel('cv', 'CV', st.cvs.map(c => [c.id, c.name]), st.cvId)}${window.extraSw ? extraSw(sel) : ''}<button data-aipr="seen" style="width:auto;padding:0 10px">${ai.seen ? 'reset first use' : 'first use'}</button><button data-pr="theme" aria-label="Toggle theme">${st.theme === 'dark' ? '☾' : '☀'}</button>`;
};

// ---------- events (capture phase, so the editor underneath never sees AI clicks) ----------
document.addEventListener('click', e => {
  if (e.target.closest('[data-aipr="seen"]')) { ai.seen = false; ai.res = {}; ai.open = {}; e.stopPropagation(); return render(); }
  const el = e.target.closest('[data-ai]');
  if (!el) { if (ai.pop && !e.target.closest('.aipop')) { ai.pop = null; if (!e.target.closest('[data-act]')) render(); } if (e.target.closest('.aipop')) e.stopPropagation(); return; }
  e.stopPropagation(); if (el.tagName === 'A') e.preventDefault();
  const target = el.dataset.t, id = el.dataset.id;
  switch (el.dataset.ai) {
    case 'ask': return request(target, el.dataset.p || ai.provider);
    case 'gotit': ai.seen = true; return request(target, ai.res[keyOf(target)].provider);
    case 'reopen': ai.open[keyOf(target)] = true; st.focus = `#aih-${target}`; return render();
    case 'close': { const k = keyOf(target), r = ai.res[k]; ai.open[k] = false; ai.pop = null; if (r.status === 'ready') r.props.forEach(p => { if (p.state !== 'open') p.fresh = false; }); else delete ai.res[k]; st.focus = `#hook-${target}`; return render(); }
    case 'chip': ai.pop = ai.pop === target ? null : target; st.focus = ai.pop ? `#prov-${ai.provider}` : `#chip-${target}`; return render();
    case 'yes': return answer(target, id, 'accepted');
    case 'no': return answer(target, id, 'dismissed');
    case 'undo': return undoIt(target, id);
    case 'cur': { ai.cur += +el.dataset.d; render(); const b = document.getElementById(el.id); (b && !b.disabled ? b : document.getElementById(el.id === 'st-next' ? 'st-prev' : 'st-next')).focus(); return; }
  }
}, true);
document.addEventListener('change', e => {
  if (e.target.dataset.aiprov != null) { ai.provider = e.target.value; st.focus = `#prov-${ai.provider}`; return render(); }
  const k = e.target.dataset.aipr; if (!k) return;
  if (k === 'step') { ai.step = +e.target.value; ai.v = STEPS[ai.step].v[0][0]; syncUrl(); }
  if (k === 'cv') { st.cvId = e.target.value; st.screen = 'editor'; st.sel = { kind: 'entry', section: 'experience', id: 'e1a9k2' }; syncUrl(); }
  if (k === 'next') { ai.next = e.target.value; Object.keys(ai.open).filter(x => ai.open[x] && x.startsWith(st.cvId + ':')).forEach(x => { ai.res[x] = ai.next === 'loading' ? { status: 'loading', provider: ai.provider } : settle(x.split(':')[1], ai.next, ai.provider); }); }
  render();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && ai.pop) { const p = ai.pop; ai.pop = null; st.focus = `#chip-${p}`; e.stopPropagation(); return render(); }
  if (e.altKey && e.target.closest && e.target.closest('[data-entry="summary"]')) e.stopPropagation(); // nothing to reorder there
}, true);

// Start on the entry with suggestions, so there is something to look at.
if (!FRAME) {
  if (!st.sel) st.sel = { kind: 'entry', section: 'experience', id: q.get('sel') === 'none' ? '-' : 'e1a9k2' };
  if (q.get('sel') === 'summary') st.sel = { kind: 'entry', section: 'summary', id: 'summary' };
  const t0 = q.get('skills') === '1' ? 'skills' : st.sel.id;
  if (q.get('ai') || q.get('skills') || !q.get('seen')) { const k = keyOf(t0); ai.open[k] = true; ai.res[k] = ai.next === 'loading' ? { status: 'loading', provider: ai.provider } : settle(t0, ai.next, ai.provider); }
  render();
}
