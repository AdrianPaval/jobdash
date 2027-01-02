import type { CvContent, CvLanguage } from "../cv/content";
import type { SentStatus } from "../applications/sent";
import type { CvSkillInput } from "../cv/schemas";
import { addDays, weekdayOf } from "../rome-day";

type PersonaSkill = Pick<CvSkillInput, "years"> & {
  slug: string;
  level?: NonNullable<CvSkillInput["level"]>;
};

/** Raise it with every change below. Guests keep what they got until they reset. */
export const SEED_VERSION = 3;

/** How many jobs a new guest finds in Apply next. */
export const SAVED_JOBS = 5;

/** The persona's name, as every page writes it. */
export const DEMO_PERSONA = "Alex Rossi (demo)";

/**
 * The demo persona (ADR 0023): made up, and marked "(demo)" wherever the name shows. Skills and the role
 * go by their slugs, because ids can differ between databases.
 */
export const PERSONA = {
  fullName: DEMO_PERSONA,
  cvNames: { en: "Software Engineer · EN (demo)", it: "Software Engineer · IT (demo)" },
  roleSlug: "software-engineer",
  /** The years are what the dates of the tagged jobs come to, apart from AWS and Git, which no job is tagged with. */
  skills: [
    { slug: "typescript", years: 5 },
    { slug: "react", years: 5 },
    { slug: "node-js", years: 4 },
    { slug: "python", years: 3 },
    { slug: "sql", years: 5 },
    { slug: "postgresql", years: 4 },
    { slug: "rest-api", years: 5 },
    { slug: "docker", years: 3 },
    { slug: "aws", years: 1 }, // shorter than most jobs ask for, so that the years hint has a case (issue #13)
    { slug: "cloud-computing", years: 3 },
    { slug: "ci-cd", years: 3 },
    { slug: "git", years: 6 },
    { slug: "back-end-development", years: 5 },
    { slug: "debugging", years: null },
    { slug: "problem-solving", years: null },
    { slug: "english", years: null, level: "C1" },
    { slug: "italian", years: null, level: "native" },
  ] satisfies PersonaSkill[],
  /** Saved in place of real jobs when too few of those suit the persona. */
  externalJobs: [
    { title: "Software Engineer", company: "Fiordo (demo)" },
    { title: "Full-stack Developer", company: "Lanterna Assicura (demo)" },
    { title: "Back-end Developer", company: "Orsa Logistica (demo)" },
    { title: "Platform Engineer", company: "Velaria (demo)" },
    { title: "Product Engineer", company: "Cantiere Nove (demo)" },
  ],
} as const;

type DemoMove = { status: SentStatus; daysAgo: number };
type SentDemo = {
  title: string;
  company: string;
  /** How many days ago each happened. */
  moves: [DemoMove, ...DemoMove[]];
  cv: CvLanguage;
  nextStep?: { inDays: number; label: Record<CvLanguage, string> };
  notes?: Record<CvLanguage, string>;
};

/**
 * The applications under way (ADR 0029), besides the one to a real job. They have an outcome, so their
 * companies are made up.
 */
export const SENT_DEMOS: SentDemo[] = [
  {
    ...{ title: "Back-end Developer", company: "Rotta Comune (demo)", cv: "en" },
    moves: [{ status: "applied", daysAgo: 24 }],
    nextStep: {
      inDays: -1,
      label: { en: "Follow up with HR", it: "Ricontattare le risorse umane" },
    },
  },
  {
    ...{ title: "Full-stack Developer", company: "Bottega Vela (demo)", cv: "en" },
    moves: [
      { status: "applied", daysAgo: 16 },
      { status: "interviewing", daysAgo: 6 },
    ],
    nextStep: {
      inDays: 3,
      label: { en: "Technical interview, 15:00", it: "Colloquio tecnico, ore 15:00" },
    },
    notes: {
      en: "First call went well: a team of five, TypeScript and PostgreSQL, one release a week.\n\nTo ask: how on-call works, how they plan the work, when they’d like me to start.\n\nTo go over: the availability search (from 2.8 seconds to under 400 milliseconds).",
      it: "Primo colloquio andato bene: team di cinque persone, TypeScript e PostgreSQL, un rilascio a settimana.\n\nDa chiedere: come funziona la reperibilità, come pianificano il lavoro, quando vorrebbero che iniziassi.\n\nDa ripassare: la ricerca delle disponibilità (da 2,8 secondi a meno di 400 millisecondi).",
    },
  },
  {
    ...{ title: "Platform Engineer", company: "Nuvola Bassa (demo)", cv: "it" },
    moves: [
      { status: "applied", daysAgo: 30 },
      { status: "rejected", daysAgo: 12 },
    ],
  },
];

/** A day to come that falls on a weekend moves to the Monday after: nobody is interviewed on a Sunday. */
export function dayFrom(today: string, inDays: number) {
  const day = addDays(today, inDays);
  const wait = inDays > 0 ? ({ 6: 2, 0: 1 }[weekdayOf(day)] ?? 0) : 0;
  return addDays(day, wait);
}

type Entry = "ferries" | "energy" | "agency" | "tides";
/** The skills used in each job and project. */
const TAGS: Record<Entry, (typeof PERSONA.skills)[number]["slug"][]> = {
  ferries: [
    ...(["typescript", "react", "node-js", "postgresql", "sql", "rest-api", "python"] as const),
    ...(["docker", "ci-cd", "cloud-computing", "back-end-development"] as const),
  ],
  energy: [
    ...(["typescript", "react", "node-js", "postgresql", "sql", "rest-api"] as const),
    "back-end-development",
  ],
  agency: ["typescript", "react", "sql", "rest-api", "back-end-development"],
  tides: ["typescript", "react"],
};

type Told = { title: string; text: string; highlights: string[] };
type Words = {
  /** Null is the role's own name. */
  headline: string | null;
  cities: Record<"own" | Exclude<Entry, "tides">, string>;
  summary: string;
  entries: Record<Entry, Told>;
  author: string;
  degree: { qualification: string; institution: string; notes: string };
  course: { name: string; issuer: string };
};

/** Each is written in its own language, not translated from the other. */
const WORDS: Record<CvLanguage, Words> = {
  en: {
    headline: null,
    cities: { own: "Genoa, Italy", ferries: "Genoa", energy: "Milan", agency: "Turin" },
    summary:
      "Software engineer with more than five years’ experience building web applications, from the database to the interface. I work mostly in TypeScript, with React and Node.js, and I enjoy the parts people only notice when they’re missing: clear APIs, tests you can trust, releases without surprises. I’ve always worked in small product teams, close to the people who use what we build.",
    entries: {
      ferries: {
        title: "Software Engineer",
        text: "Booking platform for ferry and coach operators, used by around forty companies. I’m one of a team of six and work on both the back end and the interface.",
        highlights: [
          "Redesigned the availability search on PostgreSQL: a typical search went from 2.8 seconds to under 400 milliseconds.",
          "Moved payments out of the main application into a Node.js service with its own REST API, with no downtime for customers.",
          "Set up the release pipeline with Docker and automated tests, taking the team from one release every two weeks to several a week.",
          "Wrote the nightly Python jobs that reconcile payments and flag anything that doesn’t add up.",
          "Over the past year, worked with the team on moving the platform to AWS, one service at a time.",
        ],
      },
      energy: {
        title: "Full-stack Developer",
        text: "Energy monitoring for offices and small manufacturers: dashboards, alerts and monthly reports.",
        highlights: [
          "Built the new dashboard in React and TypeScript, replacing three older tools.",
          "Designed the REST API, in Node.js and PostgreSQL, that collects readings from about 12,000 meters.",
          "Took my turn on second-line support one week in five, and turned the most frequent problems into automated checks before each release.",
        ],
      },
      agency: {
        title: "Junior Software Developer",
        text: "Web agency building websites and business software for local companies.",
        highlights: [
          "Built and maintained online shops and booking sites for around fifteen clients.",
          "Replaced one client’s shared spreadsheets with a small web application for stock and orders.",
          "Introduced code reviews and a shared component library, together with two colleagues.",
        ],
      },
      tides: {
        title: "Tide Times (demo)",
        text: "Open-source web app with tide tables for small harbours, which also works offline.",
        highlights: ["Used by two sailing clubs, with a dozen contributors so far."],
      },
    },
    author: "Creator and maintainer",
    degree: {
      qualification: "Bachelor’s degree in Computer Science",
      institution: "University of Portofranco (demo)",
      notes: "Dissertation on caching strategies for web applications that work offline.",
    },
    course: { name: "Cloud Computing Foundations", issuer: "Accademia Ponente (demo)" },
  },
  it: {
    // What people in Italy call the job, rather than the role's translated name.
    headline: "Software Engineer",
    cities: { own: "Genova", ferries: "Genova", energy: "Milano", agency: "Torino" },
    summary:
      "Da oltre cinque anni sviluppo applicazioni web, dal database all’interfaccia, soprattutto in TypeScript con React e Node.js. Mi piace curare ciò che si nota solo quando manca: API chiare, test affidabili, rilasci senza sorprese. Ho sempre lavorato in team di prodotto piccoli, a stretto contatto con chi usa ogni giorno quello che realizziamo.",
    entries: {
      ferries: {
        title: "Software Engineer",
        text: "Piattaforma di prenotazione per compagnie di traghetti e autobus, usata da una quarantina di aziende. Lavoro in un team di sei persone e mi occupo sia del back-end sia dell’interfaccia.",
        highlights: [
          "Ho riprogettato la ricerca delle disponibilità su PostgreSQL: una ricerca tipica è passata da 2,8 secondi a meno di 400 millisecondi.",
          "Ho separato i pagamenti dall’applicazione principale, creando un servizio Node.js con API REST dedicate, senza interruzioni per i clienti.",
          "Ho impostato la pipeline di rilascio con Docker e test automatici: da un rilascio ogni due settimane siamo passati a più rilasci a settimana.",
          "Ho scritto in Python le procedure notturne che riconciliano i pagamenti e segnalano le anomalie.",
          "Nell’ultimo anno ho lavorato con il team alla migrazione su AWS, un servizio alla volta.",
        ],
      },
      energy: {
        title: "Full-stack Developer",
        text: "Monitoraggio dei consumi energetici per uffici e piccole aziende produttive: dashboard, avvisi e report mensili.",
        highlights: [
          "Ho realizzato in React e TypeScript la nuova dashboard, che ha preso il posto di tre strumenti precedenti.",
          "Ho progettato le API REST, in Node.js e PostgreSQL, che raccolgono le letture di circa 12.000 contatori.",
          "Una settimana su cinque seguivo l’assistenza di secondo livello: i problemi più frequenti sono diventati controlli automatici prima di ogni rilascio.",
        ],
      },
      agency: {
        title: "Junior Software Developer",
        text: "Web agency che realizza siti e gestionali per le imprese del territorio.",
        highlights: [
          "Ho sviluppato e seguito nel tempo e-commerce e siti di prenotazione per una quindicina di clienti.",
          "Ho sostituito i fogli di calcolo condivisi di un cliente con una piccola applicazione web per magazzino e ordini.",
          "Insieme a due colleghi ho introdotto le code review e una libreria di componenti comune.",
        ],
      },
      tides: {
        title: "Orari delle maree (demo)",
        text: "Web app open source con le tavole di marea dei piccoli porti, consultabile anche senza connessione.",
        highlights: ["La usano due circoli velici e finora ha una dozzina di contributori."],
      },
    },
    author: "Ideazione e sviluppo",
    degree: {
      qualification: "Laurea triennale in Informatica",
      institution: "Università di Portofranco (demo)",
      notes: "Tesi sulle strategie di cache per le applicazioni web che funzionano offline.",
    },
    course: { name: "Fondamenti di cloud computing", issuer: "Accademia Ponente (demo)" },
  },
};

const EMPLOYERS = {
  ferries: "Molo Ventitré (demo)",
  energy: "Officine Lumen (demo)",
  agency: "Studio Girasole (demo)",
};

/** What the persona's CV says in a language. Every date counts back from `now`, so it never gets old. */
export function personaContent(
  language: CvLanguage,
  {
    now,
    roleLabel,
    skillIds,
  }: { now: Date; roleLabel: string | null; skillIds: Map<string, number> },
): CvContent {
  const { headline, cities, summary, entries, author, degree, course } = WORDS[language];
  const monthsAgo = (months: number) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months)).toISOString().slice(0, 7);
  const yearsBefore = (months: number, years: number) =>
    String(Number(monthsAgo(months).slice(0, 4)) - years);
  const told = (entry: Entry) => ({
    description: entries[entry].text,
    highlights: entries[entry].highlights,
    skillIds: TAGS[entry].flatMap((slug) => skillIds.get(slug) ?? []),
  });
  const job = (entry: keyof typeof EMPLOYERS, start: string, end: string | null) => ({
    ...{ id: `demo-${entry}`, start, end, role: entries[entry].title },
    ...{ organisation: EMPLOYERS[entry], location: cities[entry] },
    ...told(entry),
  });
  return {
    basics: {
      fullName: PERSONA.fullName,
      headline: headline ?? roleLabel,
      email: "alex.rossi@example.com",
      phone: "+39 000 000 0000",
      location: { city: cities.own, country: null },
      links: [{ id: "demo-link", label: "Portfolio", url: "https://example.com/alex-rossi" }],
    },
    summary,
    experience: [
      job("ferries", monthsAgo(37), null),
      job("energy", monthsAgo(51), monthsAgo(38)),
      job("agency", monthsAgo(65), monthsAgo(52)),
    ],
    projects: [
      {
        ...{ id: "demo-tides", start: monthsAgo(30), end: null },
        ...{ name: entries.tides.title, role: author, url: "https://example.com/tides" },
        ...told("tides"),
      },
    ],
    education: [
      { id: "demo-degree", start: yearsBefore(67, 3), end: yearsBefore(67, 0), ...degree },
    ],
    certifications: [{ id: "demo-course", issued: monthsAgo(10), url: null, ...course }],
    privacyConsent: language === "it",
  };
}
