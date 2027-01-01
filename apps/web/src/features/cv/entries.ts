import type { CvText } from "@jobdash/core/schemas";

/** The lists on the page, in the order they print. */
export const SECTIONS = ["experience", "projects", "education", "certifications"] as const;
export type Section = (typeof SECTIONS)[number];
type Saved<S extends Section> = NonNullable<CvText[S]>[number];
type Dates = { start: string | null; end: string | null };

/** What the entries of a section have, besides their two titles and their dates. */
type Shape = {
  hasText: boolean;
  hasHighlights: boolean;
  hasLocation: boolean;
  hasUrl: boolean;
  hasTags: boolean;
};
export const SHAPES: Record<Section, Shape> = {
  experience: {
    hasText: true,
    hasHighlights: true,
    hasLocation: true,
    hasUrl: false,
    hasTags: true,
  },
  projects: { hasText: true, hasHighlights: true, hasLocation: false, hasUrl: true, hasTags: true },
  education: {
    hasText: true,
    hasHighlights: false,
    hasLocation: false,
    hasUrl: false,
    hasTags: false,
  },
  certifications: {
    hasText: false,
    hasHighlights: false,
    hasLocation: false,
    hasUrl: true,
    hasTags: false,
  },
};

/** An entry while it is edited, of any section. */
export type Entry = {
  id: string;
  /** What it is: a role, a project, a qualification or a certification. */
  title: string;
  /** Where, or by whom: a company, the role in a project, a school or an issuer. */
  subtitle: string;
  /** The description, or the notes. */
  text: string;
  location: string;
  highlights: { key: string; text: string }[];
  /** The skills that were used there. Each is also one of the CV's own. */
  skillIds: number[];
  /** As they are typed. A certification has one date, which is its start here. */
  startText: string;
  endText: string;
  isOngoing: boolean;
  urlText: string;
  /** The last ones that could be saved. */
  dates: Dates;
  url: string | null;
};
export type Entries = Record<Section, Entry[]>;

/** Short, and only ever compared inside one CV. */
export const newId = () => Math.random().toString(36).slice(2, 12).padEnd(8, "0");

export const newEntry = (): Entry => ({
  id: newId(),
  title: "",
  subtitle: "",
  text: "",
  location: "",
  highlights: [],
  skillIds: [],
  startText: "",
  endText: "",
  isOngoing: true,
  urlText: "",
  dates: { start: null, end: null },
  url: null,
});

type Read = Partial<
  Record<"title" | "subtitle" | "text" | "location" | "start" | "end" | "url", string | null>
> & { id: string; highlights?: string[]; skillIds?: number[] | undefined };
const read = ({ id, start = null, end = null, url = null, ...entry }: Read): Entry => ({
  id,
  title: entry.title ?? "",
  subtitle: entry.subtitle ?? "",
  text: entry.text ?? "",
  location: entry.location ?? "",
  highlights: (entry.highlights ?? []).map((text) => ({ key: newId(), text })),
  skillIds: entry.skillIds ?? [],
  startText: start ?? "",
  endText: end ?? "",
  isOngoing: end === null,
  urlText: url ?? "",
  dates: { start, end },
  url,
});

/** An empty highlight is a line still to write, so it stays on the page. */
const linesOf = ({ highlights }: Entry) =>
  highlights.map(({ text }) => text.trim()).filter(Boolean);

type Conversion<S extends Section> = {
  read: (saved: Saved<S>) => Entry;
  save: (entry: Entry) => Saved<S>;
};
const CONVERSIONS: { [S in Section]: Conversion<S> } = {
  experience: {
    read: ({ role, organisation, description, ...job }) =>
      read({ ...job, title: role, subtitle: organisation, text: description }),
    save: (entry) => ({
      id: entry.id,
      role: entry.title,
      organisation: entry.subtitle,
      location: entry.location,
      description: entry.text,
      highlights: linesOf(entry),
      skillIds: entry.skillIds,
      ...entry.dates,
    }),
  },
  projects: {
    read: ({ name, role, description, ...project }) =>
      read({ ...project, title: name, subtitle: role, text: description }),
    save: (entry) => ({
      id: entry.id,
      name: entry.title,
      role: entry.subtitle,
      url: entry.url,
      description: entry.text,
      highlights: linesOf(entry),
      skillIds: entry.skillIds,
      ...entry.dates,
    }),
  },
  education: {
    read: ({ qualification, institution, notes, ...school }) =>
      read({ ...school, title: qualification, subtitle: institution, text: notes }),
    save: (entry) => ({
      id: entry.id,
      qualification: entry.title,
      institution: entry.subtitle,
      notes: entry.text,
      ...entry.dates,
    }),
  },
  certifications: {
    read: ({ name, issuer, issued, ...certification }) =>
      read({ ...certification, title: name, subtitle: issuer, start: issued }),
    save: (entry) => ({
      id: entry.id,
      name: entry.title,
      issuer: entry.subtitle,
      issued: entry.dates.start,
      url: entry.url,
    }),
  },
};

export const readEntries = <S extends Section>(section: S, saved: Saved<S>[]) =>
  saved.map(CONVERSIONS[section].read);
/** A section as it is saved: as a whole. */
export const toSaved = <S extends Section>(section: S, entries: Entry[]): Saved<S>[] =>
  entries.map(CONVERSIONS[section].save);

/** "2022-03" or "2022". It also takes "2022-3" and "03/2022". Null when it is no date. */
function readDate(text: string) {
  const [, year, month] = /^(\d{4})(?:[-/.](\d{1,2}))?$/.exec(text) ?? [];
  const [, monthFirst, yearLast] = /^(\d{1,2})[-/.](\d{4})$/.exec(text) ?? [];
  const foundYear = year ?? yearLast;
  const foundMonth = month ?? monthFirst;
  if (!foundYear) return null;
  if (!foundMonth) return foundYear;
  const isMonth = Number(foundMonth) >= 1 && Number(foundMonth) <= 12;
  return isMonth ? `${foundYear}-${foundMonth.padStart(2, "0")}` : null;
}

/** What is wrong with an entry's dates, and in which field. */
export type DateProblem = "start" | "startFuture" | "end" | "endBefore" | "endMissing";
export const fieldOf = (problem: DateProblem | null) =>
  problem === null ? null : problem.startsWith("start") ? "start" : "end";

/** The dates as they are typed, or why they can't be saved. `today` is such as "2026-12". */
export function readDates(
  { startText, endText, isOngoing }: Pick<Entry, "startText" | "endText" | "isOngoing">,
  today: string,
): { dates: Dates } | { problem: DateProblem } {
  const typedStart = startText.trim();
  const start = typedStart === "" ? null : readDate(typedStart);
  if (typedStart !== "" && start === null) return { problem: "start" };
  if (start !== null && start > today) return { problem: "startFuture" };
  if (isOngoing) return { dates: { start, end: null } };
  // No end is stored as "present", so an entry that is over needs one.
  if (endText.trim() === "") return { problem: "endMissing" };
  const end = readDate(endText.trim());
  if (end === null) return { problem: "end" };
  const shared = Math.min(start?.length ?? 0, end.length);
  if (start !== null && end.slice(0, shared) < start.slice(0, shared))
    return { problem: "endBefore" };
  return { dates: { start, end } };
}

/** By the user's own clock: at midnight a new month begins, also where UTC is still behind. */
export function thisMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function problemOf(entry: Entry) {
  const found = readDates(entry, thisMonth());
  return "problem" in found ? found.problem : null;
}

/**
 * A web address as it can be saved: "example.com/me" gets its "https://". Null when nothing is typed,
 * undefined when it isn't one. The server refuses a wrong one, and with it all that is saved beside it.
 */
export function readUrl(text: string, max: number) {
  const typed = text.trim();
  if (typed === "") return null;
  const address = /^[a-z][a-z\d+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`;
  if (/\s/.test(address) || address.length > max || !URL.canParse(address)) return undefined;
  const { protocol, hostname, username } = new URL(address);
  const isWeb = protocol === "https:" || protocol === "http:";
  return isWeb && !username && /[^.]\.[^.]/.test(hostname) ? address : undefined;
}

/** An address as it prints. */
export const shortUrl = (url: string) =>
  url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");

/** Takes over the dates and the address, if they can be saved. */
export function settle(entry: Entry, maxUrl: number): Entry {
  const found = readDates(entry, thisMonth());
  const url = readUrl(entry.urlText, maxUrl);
  return {
    ...entry,
    ...("dates" in found && { dates: found.dates }),
    ...(url !== undefined && { url }),
  };
}

/** Whether something in it can't be saved as it is typed. */
export const isWaiting = (entry: Entry, maxUrl: number) =>
  problemOf(entry) !== null || readUrl(entry.urlText, maxUrl) === undefined;

const LOCALES = { en: "en-GB", it: "it-IT" };
const printDate = (date: string, language: "en" | "it") =>
  date.length === 4
    ? date
    : new Intl.DateTimeFormat(LOCALES[language], {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${date}-01T00:00:00Z`));

/** "Mar 2022 – present", in the CV's language, or the one date of a certification. Empty without any. */
export function printDates(
  section: Section,
  { start, end }: Dates,
  language: "en" | "it",
  present: string,
) {
  if (section === "certifications") return start ? printDate(start, language) : "";
  if (!start && !end) return "";
  const [from, to] = [start, end].map((date) => date && printDate(date, language));
  return `${from ?? "…"} – ${to ?? present}`;
}

/** Without the tags that aren't on the CV. The same entries when there is nothing to take away. */
export function keepTags(entries: Entry[], onCv: ReadonlySet<number>) {
  const isLost = (skillId: number) => !onCv.has(skillId);
  if (!entries.some(({ skillIds }) => skillIds.some(isLost))) return entries;
  return entries.map((entry) => ({
    ...entry,
    skillIds: entry.skillIds.filter((skillId) => !isLost(skillId)),
  }));
}

/** The newest first: what goes on, then by end, then by start. Without a date it goes last. */
export function sortByDate(entries: Entry[]) {
  const end = ({ dates }: Entry) => dates.end ?? (dates.start ? "9999" : "");
  const start = ({ dates }: Entry) => dates.start ?? "";
  return entries.toSorted((a, b) => compare(end(b), end(a)) || compare(start(b), start(a)));
}
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The entries with one of them moved, or the same ones when it is at the end already. */
export function moveEntry(entries: Entry[], id: string, by: -1 | 1) {
  const from = entries.findIndex((entry) => entry.id === id);
  const moved = entries[from];
  const to = from + by;
  if (!moved || to < 0 || to >= entries.length) return entries;
  return entries.filter((entry) => entry.id !== id).toSpliced(to, 0, moved);
}

/** A link in the header, while it is edited. */
export type Link = { id: string; label: string; urlText: string; url: string | null };
type SavedLink = NonNullable<CvText["links"]>[number];

export const readLinks = (saved: SavedLink[]): Link[] =>
  saved.map(({ id, label, url }) => ({ id, label: label ?? "", urlText: url ?? "", url }));
/** Without the ones that say nothing yet. */
export const toSavedLinks = (links: Link[]): SavedLink[] =>
  links
    .filter(({ label, url }) => label.trim() !== "" || url !== null)
    .map(({ id, label, url }) => ({ id, label, url }));
