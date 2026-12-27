import { eligibleCountriesIn, type NormalizedPosting } from "@jobdash/core";

/** One of the places a job on a board can be done from. */
export type Place = {
  /** In the board's own words. */
  text: string;
  city: string | null;
  /** ISO codes. More than one for "EU", none for the whole world, null when we can't tell. */
  countries: string[] | null;
  isRemote: boolean;
};

const WORK_MODE_WORDS = /\b(remote|hybrid|on-?site)\b/gi;

/** The parts of "Rome, Italy" or "Remote - Germany", without the words about the work mode. */
const partsOf = (text: string) =>
  text
    .split(/,|\s[-–]\s|[()]/)
    .map((part) => part.replace(WORK_MODE_WORDS, "").trim())
    .filter(Boolean);

/**
 * A place that is only written out. Its last part is the country, so "Georgia, USA" isn't in Georgia.
 * "Remote" alone doesn't say from where, which is not the same as from anywhere.
 */
export function placeIn(text: string, isRemote = /\bremote\b/i.test(text)): Place {
  const parts = partsOf(text);
  return {
    text: text.trim(),
    city: parts.length > 1 ? (parts[0] ?? null) : null,
    countries: parts.length > 0 ? eligibleCountriesIn(parts.at(-1) ?? "") : null,
    isRemote,
  };
}

const isInItaly = ({ countries }: Place) => countries?.length === 1 && countries[0] === "IT";

type WhereItIs = Pick<
  NormalizedPosting,
  "workMode" | "eligibleCountries" | "locationText" | "city" | "country"
>;

/**
 * Where a job is, if somebody in Italy can take it: it has a place in Italy, or it is remote and open
 * to Italy, the EU or the world (ADR 0019). Otherwise "skipped", or "invalid" when it names places and
 * we can read none of them.
 */
export function openToItaly(
  places: Place[],
  officeMode: NormalizedPosting["workMode"],
): WhereItIs | "skipped" | "invalid" {
  if (places.every(({ countries }) => countries === null))
    return places.some(({ text }) => partsOf(text).length > 0) ? "invalid" : "skipped";
  const remote = places.flatMap(({ isRemote, countries }) =>
    isRemote && countries ? [countries] : [],
  );
  const eligible = remote.some((countries) => countries.length === 0)
    ? []
    : [...new Set(remote.flat())];
  const isRemote = remote.length > 0 && (eligible.length === 0 || eligible.includes("IT"));
  const italian = places.find(isInItaly);
  if (!italian && !isRemote) return "skipped";
  return {
    workMode: isRemote ? "remote" : officeMode,
    eligibleCountries: isRemote ? eligible : null,
    locationText: places.map(({ text }) => text).join("; ") || null,
    city: italian?.city ?? null,
    country: italian ? "IT" : null,
  };
}
