import it from "../../../../messages/it.json";
import en from "../../../../messages/en.json";
import type { PrintedCv, PrintedEntry } from "../print-cv";

export const WORDS = { en: en.cvs.printWords, it: it.cvs.printWords };

const entry = (id: string, more: Partial<PrintedEntry>): PrintedEntry => ({
  ...{ id, title: "", subtitle: "", location: "", url: null, text: "", highlights: [] },
  ...{ dates: "", tech: "" },
  ...more,
});

/** Someone who doesn't exist, with every field filled in. */
export function fictionalCv(language: "en" | "it", more: Partial<PrintedCv> = {}): PrintedCv {
  const words = WORDS[language];
  const duties =
    "Responsabilità dell’interfaccia per la gestione delle prenotazioni: progettazione, sviluppo e manutenzione di componenti accessibili, con particolare attenzione all’internazionalizzazione e alle prestazioni sui dispositivi meno recenti.";
  return {
    fullName: "Alex Rossi",
    headline: "Sviluppo front-end",
    email: "alex.rossi@example.com",
    contacts: ["alex.rossi@example.com", "+39 000 000 0000", "Città Immaginaria"],
    links: [{ id: "link-1", url: "https://alex.example/", name: "Portfolio" }],
    summary: "Perché, città, più, lunedì, virtù: un profilo con le lettere accentate.",
    sections: [
      {
        section: "experience",
        title: words.experience,
        entries: [1, 2, 3, 4].map((number) =>
          entry(`job-${number}`, {
            title: `Ruolo ${number}`,
            subtitle: `Officina Fittizia ${number}`,
            location: `Torino ${number}`,
            dates: `apr 202${number} – ${words.present}`,
            text: `Incarico ${number}. ${duties}`,
            highlights: [
              `Risultato ${number}a: caricamento della pagina principale da 4,2 a 1,3 secondi, attraverso la riorganizzazione delle dipendenze.`,
              `Risultato ${number}b: verifiche automatiche dell’accessibilità.`,
            ],
            tech: `React, TypeScript, Next.js ${number}`,
          }),
        ),
      },
      {
        section: "projects",
        title: words.projects,
        entries: [
          entry("project-1", {
            title: "Orari delle maree",
            subtitle: "Ideazione",
            url: "https://maree.example/",
            dates: `2021 – ${words.present}`,
            text: "Un progetto di prova.",
            highlights: ["Dati aperti."],
            tech: "React",
          }),
        ],
      },
      {
        section: "education",
        title: words.education,
        entries: [
          entry("school-1", {
            title: "Laurea in Informatica",
            subtitle: "Università Immaginaria",
            dates: "2014 – 2017",
            text: "110/110",
          }),
          entry("school-2", {
            title: "Corso di accessibilità",
            subtitle: "Scuola Inesistente",
            dates: "2018",
            text: `Programma. ${duties}`,
          }),
        ],
      },
      {
        section: "certifications",
        title: words.certifications,
        entries: [
          entry("certification-1", {
            title: "Web accessibile",
            subtitle: "Ente di prova",
            dates: "mag 2023",
            url: "https://ente.example/prova",
          }),
        ],
      },
    ],
    skills: "React · TypeScript · Figma",
    groups: [
      { title: words.groups.frameworks, skills: "React" },
      { title: words.groups.languages, skills: "TypeScript" },
      { title: words.groups.tools, skills: "Figma" },
    ],
    languages: `Italiano (${words.native}) · Inglese (C1)`,
    privacy: words.privacy,
    ...more,
  };
}
