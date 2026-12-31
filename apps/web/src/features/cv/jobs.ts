import type { CvText } from "@jobdash/core/schemas";

type SavedJob = NonNullable<CvText["experience"]>[number];
type Dates = Pick<SavedJob, "start" | "end">;

/** A job while it is edited. */
export type Job = {
  id: string;
  role: string;
  organisation: string;
  location: string;
  description: string;
  highlights: { key: string; text: string }[];
  /** As they are typed. */
  startText: string;
  endText: string;
  isOngoing: boolean;
  /** The last ones that could be saved. */
  dates: Dates;
};

/** Short, and only ever compared inside one CV. */
export const newId = () => Math.random().toString(36).slice(2, 12).padEnd(8, "0");

export const newJob = (): Job => ({
  id: newId(),
  role: "",
  organisation: "",
  location: "",
  description: "",
  highlights: [],
  startText: "",
  endText: "",
  isOngoing: true,
  dates: { start: null, end: null },
});

export const toJob = ({ id, start, end, highlights, ...text }: SavedJob): Job => ({
  id,
  role: text.role ?? "",
  organisation: text.organisation ?? "",
  location: text.location ?? "",
  description: text.description ?? "",
  highlights: highlights.map((one) => ({ key: newId(), text: one })),
  startText: start ?? "",
  endText: end ?? "",
  isOngoing: end === null,
  dates: { start, end },
});

/** An empty highlight is a line still to write, so it stays on the page. */
export const toSaved = ({ highlights, dates, ...job }: Job): SavedJob => ({
  id: job.id,
  role: job.role,
  organisation: job.organisation,
  location: job.location,
  description: job.description,
  highlights: highlights.map(({ text }) => text.trim()).filter(Boolean),
  ...dates,
});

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

/** What is wrong with a job's dates, and in which field. */
export type DateProblem = "start" | "startFuture" | "end" | "endBefore" | "endMissing";
export const fieldOf = (problem: DateProblem | null) =>
  problem === null ? null : problem.startsWith("start") ? "start" : "end";

/** The dates as they are typed, or why they can't be saved. `today` is such as "2026-12". */
export function readDates(
  { startText, endText, isOngoing }: Pick<Job, "startText" | "endText" | "isOngoing">,
  today: string,
): { dates: Dates } | { problem: DateProblem } {
  const typedStart = startText.trim();
  const start = typedStart === "" ? null : readDate(typedStart);
  if (typedStart !== "" && start === null) return { problem: "start" };
  if (start !== null && start > today) return { problem: "startFuture" };
  if (isOngoing) return { dates: { start, end: null } };
  // No end is stored as "present", so a job that is over needs one.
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

export function problemOf(job: Job) {
  const read = readDates(job, thisMonth());
  return "problem" in read ? read.problem : null;
}

/** Takes over the dates if they can be saved. */
export function withDates(job: Job): Job {
  const read = readDates(job, thisMonth());
  return "dates" in read ? { ...job, dates: read.dates } : job;
}

const LOCALES = { en: "en-GB", it: "it-IT" };

/** "Mar 2022 – present", in the CV's language. Empty without any date. */
export function printDates({ start, end }: Dates, language: "en" | "it", present: string) {
  if (!start && !end) return "";
  const print = (date: string) =>
    date.length === 4
      ? date
      : new Intl.DateTimeFormat(LOCALES[language], {
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        }).format(new Date(`${date}-01T00:00:00Z`));
  return `${start ? print(start) : "…"} – ${end ? print(end) : present}`;
}

/** The newest first: what goes on, then by end, then by start. Without a date it goes last. */
export function sortByDate(jobs: Job[]) {
  const end = ({ dates }: Job) => dates.end ?? (dates.start ? "9999" : "");
  const start = ({ dates }: Job) => dates.start ?? "";
  return jobs.toSorted((a, b) => compare(end(b), end(a)) || compare(start(b), start(a)));
}
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The jobs with one of them moved, or the same jobs when it is at the end already. */
export function moveJob(jobs: Job[], id: string, by: -1 | 1) {
  const from = jobs.findIndex((job) => job.id === id);
  const moved = jobs[from];
  const to = from + by;
  if (!moved || to < 0 || to >= jobs.length) return jobs;
  return jobs.filter((job) => job.id !== id).toSpliced(to, 0, moved);
}
