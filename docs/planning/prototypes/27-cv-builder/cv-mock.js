// PROTOTYPE, THROWAWAY. Mock data for "Prototype the CV builder" (issue 27).
// DEMO DATA ONLY: a fictional persona ("Alex Rossi (demo)", ADR 0023), a small skill catalog with EN/IT labels
// and aliases (ADR 0017), curated roles, and market_stat-shaped demand rows for market-fit (ADR 0020/0025).
// Shapes follow ADR 0026's CvContent / cv_skill / cv row. Nothing here is real.
window.MOCK = (() => {
  const TODAY = '2026-12'; // "as of" for suggestYears; ongoing entries run to here

  const ROLES = [
    { id: 1, en: 'Frontend developer', it: 'Sviluppatore frontend' },
    { id: 2, en: 'Full-stack developer', it: 'Sviluppatore full-stack' },
    { id: 3, en: 'Backend developer', it: 'Sviluppatore backend' },
    { id: 4, en: 'Mobile developer', it: 'Sviluppatore mobile' },
    { id: 5, en: 'DevOps / platform engineer', it: 'DevOps / platform engineer' },
    { id: 6, en: 'Data engineer', it: 'Data engineer' },
    { id: 7, en: 'QA / test engineer', it: 'QA / test engineer' },
    { id: 8, en: 'Engineering manager', it: 'Engineering manager' },
  ];

  // cat: lang | fw | tool | practice | cloud | db | domain | spoken | soft   (category factor per ADR 0020)
  const FACTOR = { lang: 1, fw: 1, tool: 1, practice: 1, cloud: 1, db: 1, domain: .5, spoken: .5, soft: .25 };
  const SKILLS = [
    [1, 'React', 'React', ['react.js', 'reactjs'], 'fw'],
    [2, 'TypeScript', 'TypeScript', ['ts'], 'lang'],
    [3, 'JavaScript', 'JavaScript', ['js', 'ecmascript', 'es6'], 'lang'],
    [4, 'Next.js', 'Next.js', ['nextjs', 'next'], 'fw'],
    [5, 'CSS', 'CSS', ['css3', 'fogli di stile'], 'lang'],
    [6, 'HTML', 'HTML', ['html5'], 'lang'],
    [7, 'Git', 'Git', ['github', 'gitlab'], 'tool'],
    [8, 'REST APIs', 'API REST', ['rest', 'restful'], 'practice'],
    [9, 'GraphQL', 'GraphQL', ['apollo'], 'tool'],
    [10, 'Tailwind CSS', 'Tailwind CSS', ['tailwind'], 'fw'],
    [11, 'Jest', 'Jest', [], 'tool'],
    [12, 'Accessibility', 'Accessibilità', ['a11y', 'wcag'], 'practice'],
    [13, 'Redux', 'Redux', ['redux toolkit'], 'fw'],
    [14, 'Testing Library', 'Testing Library', ['react testing library', 'rtl'], 'tool'],
    [15, 'Vue.js', 'Vue.js', ['vue', 'vuejs'], 'fw'],
    [16, 'Node.js', 'Node.js', ['node', 'nodejs'], 'fw'],
    [17, 'Webpack', 'Webpack', [], 'tool'],
    [18, 'Vite', 'Vite', [], 'tool'],
    [19, 'Design systems', 'Design system', ['component library', 'libreria di componenti'], 'practice'],
    [20, 'Storybook', 'Storybook', [], 'tool'],
    [21, 'Cypress', 'Cypress', [], 'tool'],
    [22, 'Playwright', 'Playwright', [], 'tool'],
    [23, 'CI/CD', 'CI/CD', ['continuous integration', 'integrazione continua', 'github actions'], 'practice'],
    [24, 'Figma', 'Figma', [], 'tool'],
    [25, 'Sass', 'Sass', ['scss'], 'lang'],
    [26, 'Performance optimisation', 'Ottimizzazione delle prestazioni', ['web performance', 'core web vitals', 'prestazioni web'], 'practice'],
    [27, 'Agile', 'Metodologie agili', ['scrum', 'kanban'], 'practice'],
    [28, 'Docker', 'Docker', ['container'], 'tool'],
    [29, 'Internationalisation', 'Internazionalizzazione', ['i18n', 'localisation', 'localizzazione'], 'practice'],
    [30, 'Angular', 'Angular', [], 'fw'],
    [31, 'React Native', 'React Native', [], 'fw'],
    [32, 'Svelte', 'Svelte', ['sveltekit'], 'fw'],
    [33, 'AWS', 'AWS', ['amazon web services'], 'cloud'],
    [34, 'Web Components', 'Web Components', ['custom elements', 'lit'], 'fw'],
    [35, 'PostgreSQL', 'PostgreSQL', ['postgres'], 'db'],
    [36, 'Cloudflare Workers', 'Cloudflare Workers', ['workers'], 'cloud'],
    [37, 'jQuery', 'jQuery', [], 'fw'],
    [38, 'AngularJS', 'AngularJS', ['angular 1'], 'fw', true], // retired in the catalog: kept on CVs with a "retired" mark
    [39, 'Communication', 'Comunicazione', [], 'soft'],
    [40, 'User experience', 'Esperienza utente', ['ux'], 'domain'],
    [101, 'English', 'Inglese', ['inglese'], 'spoken'],
    [102, 'Italian', 'Italiano', ['italiano'], 'spoken'],
    [103, 'Spanish', 'Spagnolo', ['spagnolo', 'español'], 'spoken'],
    [104, 'French', 'Francese', ['francese'], 'spoken'],
    [105, 'German', 'Tedesco', ['tedesco'], 'spoken'],
  ].map(([id, en, it, aliases, cat, retired]) => ({ id, en, it, aliases, cat, retired: !!retired }));
  const SKILL = Object.fromEntries(SKILLS.map(s => [s.id, s]));

  // Frontend developer, remote scope: [skillId, asked %, asked-as-required %]. Other scopes perturb these.
  const FRONTEND = [
    [1, 71, 62], [2, 64, 55], [3, 58, 40], [5, 52, 30], [6, 47, 25], [4, 38, 35], [101, 55, 50], [7, 41, 20], [8, 36, 28],
    [9, 31, 24], [10, 29, 18], [11, 27, 19], [12, 26, 17], [13, 22, 14], [14, 21, 12], [15, 20, 15], [16, 19, 11], [17, 17, 9],
    [18, 16, 8], [19, 16, 9], [20, 15, 7], [21, 14, 8], [22, 13, 7], [23, 13, 6], [24, 12, 4], [25, 11, 5], [26, 11, 6],
    [27, 10, 3], [28, 9, 4], [29, 8, 4], [30, 8, 5], [31, 7, 3], [32, 6, 2], [33, 6, 2], [34, 5, 2], [102, 4, 3], [40, 6, 1], [39, 18, 4],
  ];
  const POOLS = { 1: { remote: 214, italy: 88, remote_italy_ok: 131, global: 402 }, 2: { remote: 268, italy: 120, remote_italy_ok: 171, global: 510 }, 4: { remote: 41, italy: 12, remote_italy_ok: 22, global: 77 } };

  function marketFor(roleId, scope) {
    const pool = (POOLS[roleId] || POOLS[1])[scope];
    if (pool < 30) return { status: 'insufficient', n: pool };
    const bump = { remote: 0, italy: 1, remote_italy_ok: .5, global: .3 }[scope];
    const rows = FRONTEND.map(([id, asked, req]) => {
      let a = asked, r = req;
      if (id === 102) { a += 40 * bump; r += 30 * bump; } // Italian matters inside Italy
      if (id === 15 || id === 30) { a += 6 * bump; r += 4 * bump; }
      if (roleId === 2 && (id === 16 || id === 35 || id === 28)) { a += 30; r += 20; }
      a = Math.min(95, Math.round(a)); r = Math.min(a, Math.round(r));
      const s = SKILL[id];
      return { skillId: id, asked: a / 100, required: r / 100, demand: (a + r) / 100 * FACTOR[s.cat] };
    }).sort((x, y) => y.demand - x.demand).map((row, i) => ({ ...row, rank: i + 1 }));
    return { status: 'ok', pool, rows };
  }

  // ---------- the demo persona's CVs (ADR 0023 / 0026) ----------
  const id = () => Math.random().toString(36).slice(2, 10);
  const expA = 'e1a9k2', expB = 'e7f3m1', expC = 'e2q8z4', prjA = 'p5t2c9';
  const contentEN = {
    basics: {
      fullName: 'Alex Rossi', headline: 'Frontend developer, React and TypeScript',
      email: 'alex.rossi@example.com', phone: '+39 333 000 0000',
      location: { city: 'Turin', country: 'IT' },
      links: [{ id: 'l1x9a2', label: 'GitHub', url: 'https://github.com/example-alex' }, { id: 'l2b7q1', label: 'Portfolio', url: 'https://alexrossi.example.com' }],
    },
    summary: 'Frontend developer with six years of building accessible, fast React interfaces for logistics and e-commerce teams. I care about design systems, testing and getting the details right for people using assistive technology.',
    experience: [
      { id: expA, role: 'Frontend developer', organisation: 'Nimbus Logistics', location: 'Milan (hybrid)', start: '2022-03', end: null,
        description: null,
        highlights: ['Led the move of the shipment tracker from a legacy SPA to Next.js, cutting first load from 4.1 s to 1.3 s.', 'Built and documented a 40-component design system in Storybook used by three product teams.', 'Raised the tracker to WCAG 2.2 AA and set up automated accessibility checks in CI.'],
        skillIds: [1, 2, 4, 19, 20, 12, 14] },
      { id: expB, role: 'Web developer', organisation: 'Studio Fabbrica', location: 'Turin', start: '2019-06', end: '2022-02',
        description: 'Agency work for retail and hospitality clients.',
        highlights: ['Delivered 12 client sites and two React booking apps.', 'Migrated an AngularJS back office to React and Redux.'],
        skillIds: [1, 3, 13, 25, 38] },
      { id: expC, role: 'Junior developer', organisation: 'Lattice', location: 'Turin', start: '2018', end: '2019-05',
        description: null, highlights: ['Maintained marketing pages and an internal jQuery dashboard.'],
        skillIds: [3, 5, 6] },
    ],
    education: [{ id: 'd1u4n8', start: '2014', end: '2018', qualification: 'BSc Computer Science', institution: 'University of Turin', notes: null }],
    projects: [{ id: prjA, start: '2021-04', end: null, name: 'calma-datepicker', role: 'Author and maintainer', url: 'https://github.com/example-alex/calma-datepicker',
      description: 'An accessible, keyboard-first date picker for React.', highlights: ['About 900 GitHub stars; used in two public-sector projects.'], skillIds: [1, 2, 12, 20] }],
    certifications: [{ id: 'c3s6w2', name: 'Professional Scrum Master I', issuer: 'Scrum.org', issued: '2021-09', url: null }],
    privacyConsent: false,
  };
  const skillsEN = [
    { skillId: 1, years: 6, level: null }, { skillId: 2, years: 4, level: null }, { skillId: 3, years: 8, level: null },
    { skillId: 4, years: 3, level: null }, { skillId: 5, years: 8, level: null }, { skillId: 6, years: 8, level: null },
    { skillId: 14, years: null, level: null }, { skillId: 12, years: 3, level: null }, { skillId: 19, years: 2, level: null },
    { skillId: 20, years: null, level: null }, { skillId: 13, years: 3, level: null }, { skillId: 25, years: 3, level: null },
    { skillId: 7, years: 7, level: null }, { skillId: 8, years: 5, level: null }, { skillId: 38, years: 2, level: null },
    { skillId: 102, years: null, level: 'native' }, { skillId: 101, years: null, level: 'C1' },
  ];
  const clone = o => JSON.parse(JSON.stringify(o));
  const contentIT = clone(contentEN); contentIT.privacyConsent = true; // a cross-language clone, text not yet translated
  const contentFS = clone(contentEN);
  contentFS.basics.headline = null;
  contentFS.summary = null;

  const CVS = [
    { id: 'cv_en', name: 'Frontend · EN (demo)', language: 'en', targetRoleId: 1, template: 'letter', templateOptions: { techLine: true, skillYears: false }, clonedFrom: null,
      createdAt: '2026-11-02T09:12:00Z', updatedAt: '2026-12-21T18:40:00Z', content: contentEN, skills: skillsEN },
    { id: 'cv_it', name: 'Frontend · IT (demo)', language: 'it', targetRoleId: 1, template: 'letter', templateOptions: { techLine: true, skillYears: false }, clonedFrom: 'cv_en',
      createdAt: '2026-12-22T10:05:00Z', updatedAt: '2026-12-22T10:05:00Z', content: contentIT, skills: clone(skillsEN) },
    { id: 'cv_fs', name: 'Full-stack draft', language: 'en', targetRoleId: null, template: 'letter', templateOptions: { techLine: true, skillYears: false }, clonedFrom: 'cv_en',
      createdAt: '2026-12-15T20:30:00Z', updatedAt: '2026-12-16T08:02:00Z', content: contentFS, skills: clone(skillsEN).slice(0, 9) },
  ];

  const LIMITS = { name: 80, fullName: 100, headline: 120, location: 100, links: 6, summary: 1200, experience: 20, education: 10, projects: 15, certifications: 20, text120: 120, description: 1500, highlights: 8, highlight: 300, skillIds: 15, cvSkills: 80 };
  const CAPS = { guest: 5, member: 20, owner: 50 };

  return { TODAY, ROLES, SKILLS, SKILL, FACTOR, marketFor, CVS, LIMITS, CAPS, newId: id, clone };
})();
