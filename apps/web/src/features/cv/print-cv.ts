import { printDates, SECTIONS, shortUrl, type Entries, type Entry, type Link } from "./entries";
import type { PageText, PrintWords } from "./components/paper-page";
import type { printSkills } from "./print-skills";

type Options = {
  text: PageText;
  lists: Entries & { links: Link[] };
  skills: ReturnType<typeof printSkills>;
  /** The names of an entry's skills, as they print. Null when they don't. */
  tagsOf: ((tags: number[]) => string) | null;
  language: "en" | "it";
  words: PrintWords;
  hasPrivacyLine: boolean;
};
export type PrintedCv = ReturnType<typeof printCv>;
export type PrintedEntry = ReturnType<typeof printEntry>;

/**
 * What a CV prints, for the PDF and for the page to read on a phone: no spaces around the texts, and
 * nothing of what is still empty.
 */
export function printCv({ text, lists, skills, tagsOf, language, words, ...options }: Options) {
  const sections = SECTIONS.map((section) => ({
    section,
    title: words[section],
    entries: lists[section]
      .filter((entry) => !isEmpty(entry))
      .map((entry) =>
        printEntry(entry, {
          dates: printDates(section, entry.dates, language, words.present),
          tech: tagsOf?.(entry.skillIds) ?? "",
        }),
      ),
  })).filter(({ entries }) => entries.length > 0);
  return {
    fullName: text.fullName.trim(),
    headline: text.headline.trim(),
    email: text.email.trim(),
    contacts: [text.email, text.phone, text.city].map((one) => one.trim()).filter(Boolean),
    links: lists.links.flatMap(({ id, label, url }) =>
      url === null ? [] : [{ id, url, name: label.trim() || shortUrl(url) }],
    ),
    summary: text.summary.trim(),
    sections,
    ...skills,
    privacy: options.hasPrivacyLine ? words.privacy : "",
  };
}

/** Tags alone are no entry: they say what a job was done with. */
const isEmpty = ({ title, subtitle, location, text, url, dates, highlights }: Entry) =>
  ![title, subtitle, location, text, ...highlights.map((one) => one.text)].some((one) =>
    one.trim(),
  ) &&
  !url &&
  !dates.start &&
  !dates.end;

const printEntry = (entry: Entry, printed: { dates: string; tech: string }) => ({
  id: entry.id,
  title: entry.title.trim(),
  subtitle: entry.subtitle.trim(),
  location: entry.location.trim(),
  url: entry.url,
  text: entry.text.trim(),
  highlights: entry.highlights.map(({ text }) => text.trim()).filter(Boolean),
  ...printed,
});
