// PROTOTYPE, THROWAWAY. Mock applications shaped like ADR 0029. Fictional companies only.
window.MOCK = (() => {
  const TODAY = '2026-12-24';
  const ev = (...a) => a.map(([status, on], i) => ({ id: 'e' + i, status, on }));
  // snap: the CV snapshot's name and language, or null for "No CV recorded".
  const EN = { name: 'Frontend · EN (demo)', lang: 'en' }, IT = { name: 'Frontend · IT (demo)', lang: 'it' };
  const APPS = [
    { id: 'lumen', title: 'Full-stack developer', company: 'Lumen Health', ext: true, url: 'https://example.com/jobs/118', events: ev(['applied', '2026-11-30']), next: { on: '2026-12-23', label: { en: 'Follow up with HR', it: 'Ricontattare le risorse umane' } }, notes: '', snap: EN, rec: '2026-11-30' },
    { id: 'bright', title: 'Senior frontend engineer', company: 'Brightwave', where: 'Remote (EU)', src: 'Himalayas', match: 88, events: ev(['applied', '2026-12-08'], ['interviewing', '2026-12-18']), next: { on: '2026-12-27', label: { en: 'Technical interview, 15:00', it: 'Colloquio tecnico, ore 15:00' } }, notes: { en: 'First call went well. They work in two-week cycles and care about accessibility.\n\nAsk about: on-call, the design system team, start date.', it: 'La prima chiamata è andata bene. Lavorano a cicli di due settimane e tengono all’accessibilità.\n\nDa chiedere: reperibilità, il team del design system, data di inizio.' }, snap: EN, rec: '2026-12-08' },
    { id: 'cantiere', title: 'Design systems engineer', company: 'Cantiere Nove', where: 'Milano, IT', src: 'Ashby', match: 92, events: ev(['applied', '2026-11-20'], ['interviewing', '2026-11-30'], ['offer', '2026-12-19']), next: { on: '2026-12-30', label: { en: 'Reply to the offer', it: 'Rispondere all’offerta' } }, notes: '', snap: IT, rec: '2026-11-20' },
    { id: 'nordlicht', title: 'React developer', company: 'Nordlicht', where: 'Remote (Europe)', src: 'Remotive', match: 76, events: ev(['applied', '2026-11-26']), closed: '2026-12-12', notes: '', snap: EN, rec: '2026-11-26' },
    { id: 'tessera', title: 'Frontend developer, internal tools', company: 'Tessera', where: 'Torino, IT', src: 'Greenhouse', match: 81, events: ev(['applied', '2026-11-18'], ['interviewing', '2026-11-27'], ['offer', '2026-12-10'], ['interviewing', '2026-12-16']), notes: '', snap: IT, rec: '2026-11-18' },
    { id: 'fiordo', title: 'Frontend engineer', company: 'Fiordo', where: 'Remote (worldwide)', src: 'Jobicy', match: 84, events: ev(['applied', '2026-12-23']), notes: '', snap: null },
    // finished
    { id: 'quadro', title: 'UI engineer', company: 'Quadro Lab', ext: true, events: ev(['applied', '2026-11-24'], ['rejected', '2026-12-12']), notes: '', snap: EN, rec: '2026-11-24' },
    { id: 'orsa', title: 'Senior React developer', company: 'Orsa Logistica', where: 'Bologna, IT', src: 'Lever', match: 79, closed: '2026-12-01', events: ev(['applied', '2026-10-29'], ['interviewing', '2026-11-09'], ['offer', '2026-11-19'], ['interviewing', '2026-11-23'], ['offer', '2026-11-27'], ['withdrawn', '2026-12-02']), notes: '', snap: IT, rec: '2026-10-29' },
    { id: 'pontile', title: 'Web developer', company: 'Pontile Studio', where: 'Genova, IT', src: 'Jooble', match: 68, events: ev(['applied', '2026-10-20'], ['rejected', '2026-11-03']), notes: '', snap: null },
    { id: 'sestante', title: 'JavaScript developer', company: 'Sestante', where: 'Roma, IT', src: 'Remotive', match: 71, closed: '2026-09-05', purged: true, events: ev(['applied', '2026-08-10'], ['rejected', '2026-09-02']), notes: '', snap: EN, rec: '2026-08-10' },
  ];
  // Search stand-in: the same fictional companies plus jobs never sent. skills: [label, importance, on the CV]
  const JOBS = [
    { id: 'cantiere', days: 41, sal: '€48k–€60k', skills: [['React', 'req', 1], ['TypeScript', 'req', 1], ['Design systems', 'req', 1], ['Figma', 'pref', 0]] },
    { id: 'maretta', title: 'Senior React engineer', company: 'Maretta Software', where: 'Remote (Italy)', src: 'Lever', match: 90, days: 1, sal: '€50k–€62k', skills: [['React', 'req', 1], ['TypeScript', 'req', 1], ['Next.js', 'req', 1], ['GraphQL', 'pref', 0]] },
    { id: 'bright', days: 19, sal: '€52k–€65k', skills: [['React', 'req', 1], ['TypeScript', 'req', 1], ['Accessibility', 'req', 1], ['Playwright', 'pref', 0]] },
    { id: 'fiordo', days: 3, skills: [['React', 'req', 1], ['CSS', 'req', 1], ['GraphQL', 'req', 0], ['Storybook', 'pref', 1]] },
    { id: 'tessera', days: 40, sal: '€40k–€48k', skills: [['TypeScript', 'req', 1], ['React', 'req', 1], ['Vue.js', 'pref', 0]] },
    { id: 'altopiano', title: 'Frontend developer', company: 'Altopiano', where: 'Verona, IT', src: 'Jooble', match: 78, days: 0, sal: '€34k–€42k', skills: [['JavaScript', 'req', 1], ['React', 'req', 1], ['Docker', 'req', 0], ['Jest', 'pref', 1]] },
    { id: 'pontile', days: 66, skills: [['HTML', 'req', 1], ['CSS', 'req', 1], ['PHP', 'req', 0], ['WordPress', 'pref', 0]] },
  ];
  // Apply next, in order. `on` = the day it was saved. closed = in the "No longer listed" group. ext = added by hand.
  const SAVED = [
    { id: 'altopiano', on: '2026-12-24' }, { id: 'maretta', on: '2026-12-23' },
    { id: 'scirocco', title: 'Frontend engineer, checkout', company: 'Scirocco Pay', ext: true, url: 'https://example.com/careers/42', on: '2026-12-22' },
    { id: 'lanterna', title: 'Accessibility engineer', company: 'Lanterna Digitale', where: 'Genova, IT', src: 'Ashby', match: 74, req: [3, 4], on: '2026-12-19' },
    { id: 'velaria', title: 'React Native developer', company: 'Velaria', where: 'Remote (EU)', src: 'Remotive', match: 58, req: [2, 4], on: '2026-12-17' },
    { id: 'mosaico', title: 'Senior UI engineer', company: 'Mosaico', where: 'Milano, IT', src: 'Greenhouse', match: 86, req: [4, 4], on: '2026-12-09', closed: '2026-12-20', notes: { en: 'Ask what the team is like.', it: 'Chiedere com’è il team.' } },
  ];
  // CVs offered when marking as sent. tailoredFor: P4c. repair: listed but disabled (ADR 0029).
  const CVS = [
    { name: 'Frontend · EN (demo)', lang: 'en', active: true },
    { name: 'Frontend · EN (demo) · Maretta Software', lang: 'en', tailoredFor: 'maretta' },
    { name: 'Frontend · IT (demo)', lang: 'it' },
    { name: 'Full-stack · EN (demo)', lang: 'en' },
    { name: 'CV 2023 (demo)', lang: 'it', repair: true },
  ];
  const clone = o => JSON.parse(JSON.stringify(o));
  return { TODAY, APPS, JOBS, SAVED, CVS, clone };
})();
