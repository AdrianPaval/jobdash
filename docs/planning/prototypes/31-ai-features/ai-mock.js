// PROTOTYPE, THROWAWAY. Mocked AI output for issue 31, shaped like ADR 0027's Proposal. Fictional data; no model wrote or received any of it.
// Every proposed fact is already in the CV, as checkGrounding would require. `reason` follows the UI locale, `text` the CV's language.
window.AIMOCK = (() => {
  const en = MOCK.CVS.find(c => c.id === 'cv_en');
  // A highlight that repeats the description, so `remove_highlight` has something honest to do.
  en.content.experience[1].highlights.push('Client work for retail and hospitality.');
  // An IT CV whose text is already Italian, to judge the pieces at Italian length.
  const it = MOCK.clone(en);
  Object.assign(it, { id: 'cv_itx', name: 'Frontend · IT, tradotto (demo)', language: 'it', clonedFrom: null, createdAt: '2026-12-10T10:00:00Z', updatedAt: '2026-12-20T10:00:00Z' });
  it.content.basics.headline = 'Sviluppatore frontend, React e TypeScript';
  it.content.summary = 'Sviluppatore frontend con sei anni di esperienza su interfacce React accessibili e veloci per team di logistica ed e-commerce. Mi interessano i design system, i test e la cura dei dettagli per chi usa tecnologie assistive.';
  Object.assign(it.content.experience[0], { role: 'Sviluppatore frontend', location: 'Milano (ibrido)', highlights: ['Ho guidato il passaggio del tracker delle spedizioni da una vecchia SPA a Next.js, riducendo il primo caricamento da 4,1 s a 1,3 s.', 'Ho creato e documentato in Storybook un design system di 40 componenti usato da tre team di prodotto.', 'Ho portato il tracker a WCAG 2.2 AA e introdotto controlli automatici di accessibilità in CI.'] });
  MOCK.CVS.push(it);
  const hl = (now, text, r) => ({ op: 'replace', hl: true, now, text, reason: r });
  const PROPS = {
    'en:e1a9k2': [
      hl('Led the move of the shipment tracker from a legacy SPA to Next.js, cutting first load from 4.1 s to 1.3 s.', 'Cut the shipment tracker’s first load from 4.1 s to 1.3 s by leading its move from a legacy SPA to Next.js.', { en: 'Puts the result first, so a recruiter sees the number before the method.', it: 'Mette prima il risultato: chi seleziona vede il numero prima del metodo.' }),
      hl('Raised the tracker to WCAG 2.2 AA and set up automated accessibility checks in CI.', 'Raised the tracker to WCAG 2.2 AA, backed by automated accessibility checks in CI.', { en: 'Links the two halves: the checks support the result.', it: 'Collega le due parti: i controlli sostengono il risultato.' }),
      { op: 'add', hl: true, now: null, text: 'Worked in React and TypeScript, with Testing Library for component tests.', reason: { en: 'TypeScript and Testing Library are tagged on this job, but the text never mentions them.', it: 'TypeScript e Testing Library sono tra le competenze di questo lavoro, ma il testo non le cita mai.' } },
      { op: 'replace', field: 'description', now: null, text: 'Frontend work on the shipment tracker: performance, a shared design system and accessibility.', reason: { en: 'There’s no description. One line says what the job was about before the highlights.', it: 'Manca la descrizione. Una riga dice di cosa si trattava prima dei punti salienti.' } },
    ],
    'en:e7f3m1': [
      hl('Migrated an AngularJS back office to React and Redux.', 'Moved a back office from AngularJS to React and Redux.', { en: 'Shorter, and names both ends of the move.', it: 'Più breve, e indica il punto di partenza e quello di arrivo.' }),
      { op: 'remove', hl: true, now: 'Client work for retail and hospitality.', text: null, reason: { en: 'Says the same as the description above.', it: 'Ripete la descrizione qui sopra.' } },
    ],
    'en:p5t2c9': [{ op: 'replace', field: 'description', now: 'An accessible, keyboard-first date picker for React.', text: 'A date picker for React, built keyboard-first and accessible.', reason: { en: 'Says what it is before how it was built.', it: 'Dice prima cos’è, poi com’è fatto.' } }],
    'en:summary': [
      { op: 'replace', path: 'basics.headline', now: 'Frontend developer, React and TypeScript', text: 'Frontend developer: React, TypeScript, accessibility', reason: { en: 'Accessibility runs through your entries but isn’t in the headline.', it: 'L’accessibilità ricorre nelle tue voci, ma nel titolo non c’è.' } },
      { op: 'replace', path: 'summary', now: en.content.summary, text: 'Frontend developer with six years of building accessible, fast React interfaces for logistics and e-commerce teams. I build and document design systems, test what I ship and get the details right for people using assistive technology.', reason: { en: '“I care about” is an opinion. This says what you do.', it: '“Mi interessa” è un’opinione. Così dici cosa fai.' } },
    ],
    'it:e1a9k2': [
      hl(it.content.experience[0].highlights[0], 'Ho ridotto il primo caricamento del tracker delle spedizioni da 4,1 s a 1,3 s, guidandone il passaggio da una vecchia SPA a Next.js.', { en: 'Puts the result first, so a recruiter sees the number before the method.', it: 'Mette prima il risultato: chi seleziona vede il numero prima del metodo.' }),
      hl(it.content.experience[0].highlights[2], 'Ho portato il tracker a WCAG 2.2 AA, con controlli automatici di accessibilità in CI a sostegno del risultato.', { en: 'Links the two halves: the checks support the result.', it: 'Collega le due parti: i controlli sostengono il risultato.' }),
      { op: 'add', hl: true, now: null, text: 'Ho lavorato in React e TypeScript, usando Testing Library per i test dei componenti.', reason: { en: 'TypeScript and Testing Library are tagged on this job, but the text never mentions them.', it: 'TypeScript e Testing Library sono tra le competenze di questo lavoro, ma il testo non le cita mai.' } },
    ],
  };
  // Suggest skills: mentions already resolved through the alias table. `tag` = the skill is on the CV, only the entry tag is new.
  const SKILLS = {
    en: [
      { skillId: 23, sec: 'experience', entryId: 'e1a9k2', evidence: 'automated accessibility checks in CI' },
      { skillId: 26, sec: 'experience', entryId: 'e1a9k2', evidence: 'cutting first load from 4.1 s to 1.3 s' },
      { skillId: 37, sec: 'experience', entryId: 'e2q8z4', evidence: 'an internal jQuery dashboard' },
      { skillId: 7, sec: 'projects', entryId: 'p5t2c9', evidence: 'About 900 GitHub stars' },
    ],
    it: [
      { skillId: 23, sec: 'experience', entryId: 'e1a9k2', evidence: 'controlli automatici di accessibilità in CI' },
      { skillId: 26, sec: 'experience', entryId: 'e1a9k2', evidence: 'riducendo il primo caricamento da 4,1 s a 1,3 s' },
    ],
    unresolved: ['SPA'],
  };
  return { PROPS, SKILLS };
})();
