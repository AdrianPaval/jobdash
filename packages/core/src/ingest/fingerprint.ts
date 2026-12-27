import { isAllUnderstood } from "./location";
import { companyKey, matchable, requisitionKeyOf } from "./matchable";
import type { NormalizedPosting } from "./normalized-posting";

type Opening = Pick<
  NormalizedPosting,
  "companyName" | "title" | "workMode" | "eligibleCountries" | "locationText" | "city" | "country"
>;

/**
 * Where a job is, exactly: the countries a remote one accepts, or else the city. Null when the
 * source doesn't say or we understand only a part, because two unknown places aren't the same place.
 */
function placeOf({ workMode, eligibleCountries, locationText, city, country }: Opening) {
  if (workMode === "remote") {
    // A source that fills in a country has read every place of the job. Otherwise there is only the text.
    const isKnown = country !== null || isAllUnderstood(locationText ?? "");
    if (!eligibleCountries || !isKnown) return null;
    return `remote:${[...eligibleCountries].sort().join(",") || "*"}`;
  }
  return city && country ? `${country}:${matchable(city)}` : null;
}

/**
 * What postings of the same job share, whatever their source: company, title and place. Null matches
 * nothing. It would rather show a job twice than merge two different ones (ADR 0016).
 */
export function fingerprintOf(opening: Opening) {
  const place = placeOf(opening);
  return place && `${requisitionKeyOf(companyKey(opening.companyName), opening.title)}|${place}`;
}
