import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { expect, test } from "vitest";
import type { PrintedCv } from "../print-cv";
import { fictionalCv, WORDS } from "../testing/fictional-cv";
import { cutWord } from "./hyphenate";
import { makePdf } from "./make-pdf";
import { startPdfWorker } from "./show-pages";

const TEMPLATES = ["letter", "compact"] as const;
type Template = (typeof TEMPLATES)[number];

/** The lines of each page in the order that the file has them, which is how a program reads a CV. */
async function read(cv: PrintedCv, template: Template, language: "en" | "it" = "it") {
  const file = await makePdf({ cv, template, language, words: WORDS[language] });
  startPdfWorker();
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const pdf = await task.promise;
  const pages: string[][] = [];
  const links: string[] = [];
  /** Signs that stand for more than one letter, such as a joined "fi". */
  const joined: string[] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number);
    const { items } = await page.getTextContent();
    const text = items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : ""));
    pages.push(
      text
        .join("")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    );
    const { fnArray, argsArray } = await page.getOperatorList();
    for (const [index, operation] of fnArray.entries()) {
      if (operation !== OPS.showText) continue;
      const [glyphs] = argsArray[index] as [(number | { unicode: string })[]];
      for (const glyph of glyphs)
        if (typeof glyph === "object" && glyph.unicode.length > 1) joined.push(glyph.unicode);
    }
    for (const one of (await page.getAnnotations()) as { url?: string }[])
      if (one.url) links.push(one.url);
  }
  const { info } = (await pdf.getMetadata()) as { info: { Title?: string } };
  await task.destroy();
  return { pages, links, joined, title: info.Title };
}
/** Without the cuts at the ends of lines. */
const join = (pages: string[][]) =>
  pages.flat().join(" ").replaceAll("- ", "").replace(/\s+/g, " ");

const ORDER = {
  letter: [
    ...["Alex Rossi", "Sviluppo front-end", "alex.rossi@example.com", "+39 000 000 0000"],
    ...["Città Immaginaria", "Portfolio", "Profilo", "Perché, città, più, lunedì, virtù"],
    ...["Esperienza professionale", "Ruolo 1 · Officina Fittizia 1", "apr 2021 – in corso"],
    ...["Torino 1", "Incarico 1", "internazionalizzazione", "• Risultato 1a", "• Risultato 1b"],
    ...["Tecnologie: React, TypeScript, Next.js 1", "Ruolo 2", "Ruolo 3", "Ruolo 4"],
    ...["Progetti", "Orari delle maree · Ideazione", "maree.example", "Un progetto di prova."],
    ...["Dati aperti.", "Tecnologie: React", "Formazione", "Laurea in Informatica", "110/110"],
    ...["Certificazioni", "Web accessibile · Ente di prova", "mag 2023", "ente.example/prova"],
    ...["Competenze", "React · TypeScript · Figma", "Lingue", "Italiano (madrelingua)"],
    "Autorizzo il trattamento",
  ],
  compact: [
    ...["Alex Rossi", "Sviluppo front-end", "alex.rossi@example.com", "+39 000 000 0000"],
    ...["Città Immaginaria", "Portfolio", "COMPETENZE", "Framework e librerie: React"],
    ...["Linguaggi: TypeScript", "Strumenti: Figma", "LINGUE", "Italiano (madrelingua)"],
    ...["PROFILO", "Perché, città, più, lunedì, virtù", "ESPERIENZA PROFESSIONALE"],
    ...["Ruolo 1 · Officina Fittizia 1", "apr 2021 – in corso", "Torino 1", "Incarico 1"],
    ...["internazionalizzazione", "• Risultato 1a", "• Risultato 1b"],
    ...["Tecnologie: React, TypeScript, Next.js 1", "Ruolo 2", "Ruolo 3", "Ruolo 4"],
    ...["PROGETTI", "Orari delle maree · Ideazione", "maree.example", "Un progetto di prova."],
    ...["Dati aperti.", "Tecnologie: React", "FORMAZIONE", "Laurea in Informatica", "110/110"],
    ...["CERTIFICAZIONI", "Web accessibile", "ente.example/prova", "Autorizzo il trattamento"],
  ],
};

test.each(TEMPLATES)(
  "%s prints every field as text, in the order of the page",
  async (template) => {
    const { pages, links, joined, title } = await read(fictionalCv("it"), template);
    const text = join(pages);
    let from = 0;
    for (const part of ORDER[template]) {
      const at = text.indexOf(part, from);
      expect(at, `${part} after ${text.slice(Math.max(0, from - 60), from)}`).toBeGreaterThan(-1);
      from = at + part.length;
    }
    expect(links).toEqual([
      "mailto:alex.rossi@example.com",
      "https://alex.example/",
      "https://maree.example/",
      "https://ente.example/prova",
    ]);
    expect(joined, "some programs read these as their first letter").toEqual([]);
    expect(title).toBe("Alex Rossi – CV");
  },
);

test.each(TEMPLATES)("%s leaves out what is empty", async (template) => {
  const nothing = { fullName: "", headline: "", email: "", contacts: [], links: [], summary: "" };
  const lists = { sections: [], skills: "", groups: [], languages: "", privacy: "" };
  const { pages } = await read({ ...nothing, ...lists }, template);
  expect(pages).toEqual([[]]);
});

test("an English CV has English headings, and its words are never cut", async () => {
  const words = "An internationalisation specialist. ".repeat(12).trim();
  const { pages } = await read(fictionalCv("en", { summary: words }), "letter", "en");
  const text = pages.flat().join(" ");
  expect(text).toContain("Experience");
  expect(text).toContain("apr 2021 – present");
  expect(text).toContain("Tech: React");
  expect(text).toContain(words);
});

test.each(TEMPLATES)(
  "no title is alone at the foot of a page in %s",
  async (template) => {
    const headings = Object.values(WORDS.it).filter((word) => typeof word === "string");
    const isTitle = (line: string) =>
      headings.some((heading) => heading.toLowerCase() === line.toLowerCase()) ||
      /^(Ruolo \d|Officina|Torino|apr 20|Orari|maree|2021|Laurea|Università|2014|Corso|Scuola|2018|Web|Ente|mag)/.test(
        line,
      );
    const cut = new Set<string>();
    // Line by line, so that the page ends at another place each time.
    for (let lines = 1; lines <= 16; lines += 1) {
      const summary = Array.from({ length: lines }, () => "Una riga.").join("\n");
      const { pages } = await read(fictionalCv("it", { summary }), template);
      expect(pages.length).toBeGreaterThan(1);
      for (const page of pages.slice(0, -1)) {
        const last = page.at(-1) ?? "";
        expect(isTitle(last), `with ${lines} lines the page ends with “${last}”`).toBe(false);
        cut.add(last);
      }
    }
    expect(cut.size).toBeGreaterThan(3);
  },
  60_000,
);

test("Italian words are cut between syllables, and names and addresses stay whole", () => {
  expect(cutWord("responsabilità,", "it")).toEqual(["re", "spon", "sa", "bi", "li", "tà,"]);
  for (const word of ["TypeScript", "alex.rossi@example.com", "maree.example/prova", "2023"])
    expect(cutWord(word, "it")).toEqual([word]);
  expect(cutWord("responsibility", "en")).toEqual(["responsibility"]);
  const address = `https://example.com/${"a".repeat(30)}`;
  const pieces = cutWord(address, "it") as { string: string; hyphen: null }[];
  expect(pieces.map(({ string }) => string).join("")).toBe(address);
  expect(pieces.every(({ hyphen }) => hyphen === null)).toBe(true);
});
