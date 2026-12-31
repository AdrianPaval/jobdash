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

/** Cities that a board may name without their country. In "Rome, Georgia" there is more to read. */
const ITALIAN_CITIES = new Set(
  (
    "bari bergamo bologna brescia cagliari catania firenze florence genoa genova milan milano naples " +
    "napoli padova padua palermo pisa roma rome torino trento trieste turin venezia venice verona"
  ).split(" "),
);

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
  const [only = ""] = parts;
  if (parts.length === 1 && ITALIAN_CITIES.has(only.toLowerCase()))
    return { text: text.trim(), city: only, countries: ["IT"], isRemote };
  return {
    text: text.trim(),
    city: parts.length > 1 ? (parts[0] ?? null) : null,
    countries: parts.length > 0 ? eligibleCountriesIn(parts.at(-1) ?? "") : null,
    isRemote,
  };
}

const isInItaly = ({ countries }: Place) => countries?.length === 1 && countries[0] === "IT";

/** The places in a text such as "Italy, Spain, Remote", or the one place that it is. */
export function placesIn(text: string): Place[] {
  const whole = placeIn(text);
  const each = partsOf(text).map((part) => placeIn(part, whole.isRemote));
  const isList = each.every(({ city, countries }) => city === null && countries !== null);
  return isList && each.some(isInItaly) ? each : [whole];
}

/** A place that comes in fields. Without a code it goes by the country's name. */
export function placeOf(
  {
    city,
    country,
    code,
  }: { city?: string | null | undefined; country: string; code?: string | null | undefined },
  isRemote: boolean,
): Place {
  const town = city?.trim() || null;
  return {
    text: [town, country].filter(Boolean).join(", "),
    city: town,
    countries: code ? [code] : eligibleCountriesIn(country),
    isRemote,
  };
}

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
  // A remote job with a place we can't read has no country, so it is never linked (ADR 0016).
  const isPartlyRead = isRemote && places.some(({ countries }) => countries === null);
  if (!italian && !isRemote) return "skipped";
  return {
    workMode: isRemote ? "remote" : officeMode,
    eligibleCountries: isRemote ? eligible : null,
    locationText: places.map(({ text }) => text).join("; ") || null,
    city: italian?.city ?? null,
    country: italian && !isPartlyRead ? "IT" : null,
  };
}
