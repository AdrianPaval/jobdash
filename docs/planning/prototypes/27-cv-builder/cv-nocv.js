// PROTOTYPE, THROWAWAY. Round 4: the CVs page empty state and DESIGN.md's no-CV states on every surface
// (ADR 0026: with no CV, or none active, every surface works; match vocabulary steps back, no ✓/✗, no vermilion).
window.NOCV = (() => {
  const JOBS = [
    { id: 1, title: 'Senior frontend engineer', company: 'Brightwave', where: 'Remote · EU', salary: '€55k–70k', posted: 'today', isNew: true, skills: [['React', 'req'], ['TypeScript', 'req'], ['GraphQL', 'req'], ['Testing Library', 'pref'], ['Storybook', 'pref']] },
    { id: 2, title: 'Frontend developer', company: 'Brightwave', where: 'Milan · hybrid', salary: '€42k–52k', posted: 'today', isNew: true, skills: [['React', 'req'], ['JavaScript', 'req'], ['CSS', 'req'], ['Italian', 'req'], ['Jest', 'pref']] },
    { id: 3, title: 'React developer', company: 'Nordlicht', where: 'Remote · open to Italy', salary: '—', posted: '1 day ago', skills: [['React', 'req'], ['Next.js', 'req'], ['Tailwind CSS', 'pref'], ['Vercel', 'other']] },
    { id: 4, title: 'Frontend engineer, design systems', company: 'Fiordo', where: 'Remote · EU', salary: '€50k–62k', posted: '2 days ago', skills: [['TypeScript', 'req'], ['Design systems', 'req'], ['Accessibility', 'req'], ['Figma', 'pref']] },
    { id: 5, title: 'Full-stack developer (Node/React)', company: 'Tessera', where: 'Turin · on-site', salary: '€38k–45k', posted: '3 days ago', skills: [['Node.js', 'req'], ['React', 'req'], ['PostgreSQL', 'req'], ['Docker', 'pref'], ['English', 'req']] },
    { id: 6, title: 'UI engineer', company: 'Lumen Health', where: 'Remote · global', salary: '$90k–120k', posted: '4 days ago', skills: [['Vue.js', 'req'], ['TypeScript', 'req'], ['CSS', 'pref']] },
  ];
  const TOP = [['English', 58], ['React', 41], ['TypeScript', 37], ['Python', 33], ['SQL', 29], ['Docker', 25], ['AWS', 24], ['JavaScript', 23]];
  const S = {
    en: {
      search: 'Search', searchPh: 'Search titles, companies or skills', remote: 'Remote', italy: 'Italy', scope: 'Remote jobs open to Italy', demo: 'Sandbox · demo CV, real jobs',
      colTitle: 'Job', colSalary: 'Salary', colMatch: 'Match', colPosted: 'Posted', noMatchTip: 'Add a CV to see your match', matchDisabled: 'Best match needs a CV',
      legendReq: 'Required', legendOther: 'Preferred or unspecified', legendNote: 'Without a CV, skills show what each job asks for, not what you have.',
      addCvMatch: 'Add a CV to see how you match', save: 'Save to Apply next', open: 'Open posting', req: 'Required skills', pref: 'Preferred and other skills', newTag: 'new',
      applyNext: 'Apply next', resort: 'Re-sort by match', resortWhy: 'Add a CV to sort by match. Your order is kept.', saved: 'saved',
      insights: 'Market insights', role: 'Role', allRoles: 'All tech roles', lede: n => `<b>${n}</b> tech jobs in the last 90 days: <span class="u">remote and open to Italy</span>.`, addCvRole: 'Add a CV with a target role to see your coverage',
      skillsH: 'Most requested skills', askedIn: 'Asked in', rank: '#', skill: 'Skill',
      emptyH: 'No CV yet', emptyP: 'Search scores every job against your active CV. Until you add one, jobs show “—” instead of a match, and skills show only what each job asks for.',
      turnsOn: 'A CV turns on', perks: ['a match % on every job, with the skills you have and the ones you miss', 'market fit for your target role', '“Re-sort by match” in Apply next'],
      start: 'Start your first CV', create: 'Create CV', railNone: 'No CV yet', railCreate: 'Create a CV', railChoose: 'Choose a CV', noActive: 'You have CVs, but none is active. Pick one to score jobs against.',
    },
    it: {
      search: 'Cerca', searchPh: 'Cerca titoli, aziende o competenze', remote: 'Da remoto', italy: 'Italia', scope: 'Da remoto, aperte all’Italia', demo: 'Sandbox · CV dimostrativo, annunci reali',
      colTitle: 'Annuncio', colSalary: 'Retribuzione', colMatch: 'Corrispondenza', colPosted: 'Pubblicato', noMatchTip: 'Aggiungi un CV per vedere la corrispondenza', matchDisabled: 'L’ordinamento per corrispondenza richiede un CV',
      legendReq: 'Obbligatoria', legendOther: 'Preferita o non indicata', legendNote: 'Senza un CV, le competenze mostrano cosa chiede l’annuncio, non cosa hai tu.',
      addCvMatch: 'Aggiungi un CV per vedere quanto corrispondi', save: 'Salva tra le prossime', open: 'Apri l’annuncio', req: 'Competenze obbligatorie', pref: 'Competenze preferite e altre', newTag: 'nuovo',
      applyNext: 'Prossime candidature', resort: 'Riordina per corrispondenza', resortWhy: 'Aggiungi un CV per ordinare per corrispondenza. Il tuo ordine resta.', saved: 'salvato',
      insights: 'Mercato del lavoro', role: 'Ruolo', allRoles: 'Tutti i ruoli tech', lede: n => `<b>${n}</b> annunci tech negli ultimi 90 giorni: <span class="u">da remoto e aperti all’Italia</span>.`, addCvRole: 'Aggiungi un CV con un ruolo target per vedere quanto copri',
      skillsH: 'Competenze più richieste', askedIn: 'Richiesta nel', rank: 'n°', skill: 'Competenza',
      emptyH: 'Nessun CV', emptyP: 'Cerca confronta ogni annuncio con il tuo CV attivo. Finché non ne aggiungi uno, gli annunci mostrano “—” al posto della corrispondenza e le competenze mostrano solo cosa chiede l’annuncio.',
      turnsOn: 'Con un CV hai', perks: ['la corrispondenza in % su ogni annuncio, con le competenze che hai e quelle che mancano', 'l’affinità con il mercato per il tuo ruolo target', '“Riordina per corrispondenza” nelle prossime candidature'],
      start: 'Inizia il tuo primo CV', create: 'Crea il CV', railNone: 'Nessun CV', railCreate: 'Crea un CV', railChoose: 'Scegli un CV', noActive: 'Hai dei CV, ma nessuno è attivo. Scegline uno con cui confrontare gli annunci.',
    },
  };
  return { JOBS, TOP, S };
})();
