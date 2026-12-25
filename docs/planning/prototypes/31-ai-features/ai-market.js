// PROTOTYPE, THROWAWAY. Issue 31, P4c: Market-grounded review (ADR 0027 feature 5). ?step=8&v=M1|M2
//   M1 Own panel · M2 Inside the card      where the review sits next to the market-fit card
// ?mk=idle | ready | changed. Every figure is read from the card's computed numbers; the advice text is MOCKED.
// Advice only: nothing here changes the CV, so there is no Accept.
const MK = {
  en: {
    btn: 'Review my CV against the market', title: 'Market review', load: 'Comparing your CV with the market…', sends: w => `Sends your skills, headline and job titles to ${w}`, kind: { strength: 'Strengths', unproven: 'On your CV, but not shown', gap: 'Gaps' }, show: 'Show on page',
    changed: 'Your CV has changed since this review. Regenerate it to include the changes.', scope: s => `For ${s}`, ready: n => `Market review ready. ${n} points.`, withheld: '1 point withheld: its figures didn’t match the market data.',
    verdict: r => `A strong base for ${r} roles: React, TypeScript and accessibility are all backed by your jobs. GraphQL is the most requested skill you don’t have.`,
    pts: { 1: a => `Asked in ${a}. Two of your jobs show it, with results a recruiter can check.`, 12: a => `Asked in ${a}. The WCAG 2.2 AA work at Nimbus Logistics is specific and recent.`, 8: a => `Asked in ${a}. It’s in your skills, but no job or project mentions it. If you used APIs at Nimbus Logistics, say where.`, 7: a => `Asked in ${a}. No entry is tagged with it. Your open-source project is the natural place.`, 9: a => `Asked in ${a}. If you’ve used it, add it. If not, it’s the gap worth closing first.`, 10: a => `Asked in ${a}. You already know CSS and Sass, so this one is a short step.` },
  },
  it: {
    btn: 'Confronta il mio CV con il mercato', title: 'Confronto con il mercato', load: 'Confronto del CV con il mercato in corso…', sends: w => `Invia competenze, titolo e ruoli a ${w}`, kind: { strength: 'Punti di forza', unproven: 'Nel CV, ma non dimostrate', gap: 'Lacune' }, show: 'Mostra nella pagina',
    changed: 'Il CV è cambiato dopo questo confronto. Rigeneralo per includere le modifiche.', scope: s => `Per ${s}`, ready: n => `Confronto con il mercato pronto. ${n} punti.`, withheld: '1 punto nascosto: le cifre non corrispondevano ai dati di mercato.',
    verdict: r => `Una buona base per il ruolo di ${r}: React, TypeScript e accessibilità sono dimostrati dai tuoi lavori. GraphQL è la competenza più richiesta che ti manca.`,
    pts: { 1: a => `Richiesta nel ${a}. La dimostrano due tuoi lavori, con risultati verificabili.`, 12: a => `Richiesta nel ${a}. Il lavoro su WCAG 2.2 AA in Nimbus Logistics è concreto e recente.`, 8: a => `Richiesta nel ${a}. È tra le competenze, ma nessun lavoro o progetto la cita. Se hai usato API in Nimbus Logistics, indica dove.`, 7: a => `Richiesta nel ${a}. Nessuna voce la riporta. Il tuo progetto open source è il posto giusto.`, 9: a => `Richiesta nel ${a}. Se l’hai usata, aggiungila. Se no, è la prima lacuna da colmare.`, 10: a => `Richiesta nel ${a}. Conosci già CSS e Sass, quindi il passo è breve.` },
  },
};
const K8 = () => MK[st.lang], PTS = [['strength', 1, 'e1a9k2'], ['strength', 12, 'e1a9k2'], ['unproven', 8, 'e1a9k2'], ['unproven', 7, 'p5t2c9'], ['gap', 9, null], ['gap', 10, null]];
const sigOf = c => JSON.stringify([c.content, c.skills, c.targetRoleId]);
const mv = () => ai.step === 8 ? ai.v : 'M2', mR = () => ai.res[keyOf('market')], mOpen = () => !!(mR() && ai.open[keyOf('market')]);
Object.keys(AIT).forEach(l => { AIT[l].loading.market = MK[l].load; AIT[l].sends.market = MK[l].sends; });
const baseM = { request, body, hook, fitCard };
const mReady = provider => ({ status: 'ready', provider, model: MODEL.entry[provider], at: clock(), props: [], points: true, withheld: 0, held: true, sig: sigOf(cv()), scope: st.scope });
request = function (target, provider) {
  if (target !== 'market') return baseM.request(target, provider);
  const k = keyOf('market'), id = st.cvId; ai.pop = null; ai.open[k] = true; st.focus = '#aih-market';
  if (!ai.seen) { ai.res[k] = { status: 'notice', provider }; return render(); }
  if (['guest', 'member', 'days30', 'pool', 'global', 'rate'].includes(ai.next)) { ai.res[k] = settle('market', ai.next, provider); say(errText(ai.res[k])); return render(); }
  ai.res[k] = { status: 'loading', provider }; say(K8().load); render(); if (ai.next === 'loading') return;
  setTimeout(() => { ai.res[k] = ['down', 'invalid'].includes(ai.next) ? settle('market', ai.next, provider) : mReady(provider); const r = ai.res[k]; say(r.err ? errText(r) : K8().ready(PTS.length)); ai.left = Math.max(0, ai.left - 7); if (st.cvId === id) render(); }, 1700);
};
const asked = id => pct(demandOf(cv(), id).asked);
const chipM = (k, id) => k === 'strength' ? `<span class="c ok">${ic('check', 'i s')}${esc(skillName(id))}</span>` : k === 'gap' ? `<span class="c gap">${ic('x', 'i s')}${esc(skillName(id))}</span>` : `<span class="c opt">${esc(skillName(id))}</span>`;
const pointsOf = k => PTS.filter(p => p[0] === k).map(([, id, e]) => `<li>${chipM(k, id)}<p>${esc(K8().pts[id](asked(id)))}${e ? ` <button class="lnk" data-mk="show" data-e="${e}" aria-label="${esc(K8().show)}: ${esc(entryTitle(findEntry(e).sec, findEntry(e).e))}">${esc(K8().show)}</button>` : ''}</p></li>`).join('');
body = function (target, r) {
  if (target !== 'market') return baseM.body(target, r);
  const kinds = mv() === 'M2' ? ['strength', 'unproven'] : ['strength', 'unproven', 'gap'];
  return `<div class="aib mkb"><p class="mkv">${esc(K8().verdict(roleName(cv().targetRoleId).toLowerCase()))}</p>${r.sig !== sigOf(cv()) ? `<p class="mkc">${ic('info', 'i s')}<span>${esc(K8().changed)}</span></p>` : ''}${kinds.map(k => `<h4>${esc(K8().kind[k])}</h4><ul>${pointsOf(k)}</ul>`).join('')}</div><p class="aiw">${ic('eye', 'i s')}<span>${esc(K8().withheld)}</span></p>`;
};
hook = function (target) {
  if (target !== 'market') return baseM.hook(target); if (mOpen()) return '';
  return `<div class="mkh"><button class="btn sm" id="hook-market" data-ai="${mR() && mR().points ? 'reopen' : 'ask'}" data-t="market" aria-describedby="disc-market">${ic('sparkle', 'i s')}${esc(mR() && mR().points ? K8().title : K8().btn)}</button>${mR() && mR().points ? '' : disclosure('market', ai.provider)}</div>`;
};
const mPanel = () => panel('market').replace(/(<h3 id="aih-market" tabindex="-1">)([^<]*)(<\/h3>)(<span class="meta"><\/span>)?/, (m, a, b, c) => a + (b === esc(A().title) ? esc(K8().title) : b) + c + (mR().points ? `<span class="meta">${esc(K8().scope(t().scopeShort[mR().scope]))}</span>` : ''));
fitCard = function (mode) {
  const h = baseM.fitCard(mode); if (ai.step < 8 || mode !== 'compact' || PHONE.matches || st.screen !== 'editor' || fitFor(cv(), st.scope).status !== 'ok') return h;
  const p = `<div class="tlp mkp">${hook('market')}${mPanel()}</div>`;
  if (mv() === 'M1') return h + p;
  let x = h.replace(/(<div class="figsub">[\s\S]*?<\/div><\/div>)/, m => m + p);
  if (mOpen() && mR().points) PTS.filter(q0 => q0[0] === 'gap').forEach(([, id]) => { x = x.replace(new RegExp(`(<button class="btn sm" data-act="addgap" data-skill="${id}"[\\s\\S]*?</button>)(</li>)`), (m, a, b) => `${a}<p class="mkg">${ic('sparkle', 'i s')}<span>${esc(K8().pts[id](asked(id)).replace(/^[^.]*\. /, ''))}</span></p>${b}`); });
  return x;
};
window.addEventListener('click', e => { const el = e.target.closest('[data-mk]'); if (!el) return; e.stopPropagation(); if (!WIDE.matches && st.detailsOpen) { st.detailsOpen = false; render(); } document.querySelector(`.paper [data-entry="${el.dataset.e}"]`)?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, true);
function mkStart() { st.screen = 'editor'; st.cvId = 'cv_en'; st.sel = null; st.dialog = null; const k = q.get('mk') || 'ready'; if (k === 'idle') return; ai.open[keyOf('market')] = true; ai.res[keyOf('market')] = mReady(ai.provider); if (k === 'changed') mR().sig = ''; }
document.addEventListener('change', e => { if (e.target.dataset.aipr === 'step') { if (ai.step === 8) mkStart(); render(); } });
if (ai.step === 8 && !FRAME) { mkStart(); render(); }
