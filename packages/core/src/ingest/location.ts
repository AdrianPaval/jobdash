const EU = "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(
  " ",
);
const EUROPE = [
  ...EU,
  ..."AL AD BA BY CH FO GB GI IS LI MC MD ME MK NO RS SM TR UA VA XK".split(" "),
];
const MIDDLE_EAST = "AE BH IL IQ JO KW LB OM PS QA SA SY YE".split(" ");
const AFRICA = (
  "AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR " +
  "MU MW MZ NA NE NG RW SC SD SL SN SO SS ST SZ TD TG TN TZ UG ZA ZM ZW"
).split(" ");
const ASIA = "AF AM AZ BD BN BT CN GE HK ID IN JP KG KH KR KZ LA LK MM MN MO MV MY".split(" ");
const ASIA_REST = "NP PH PK SG TH TJ TL TM TW UZ VN".split(" ");
const OCEANIA = "AU FJ NZ PG WS".split(" ");
const LATIN_AMERICA =
  "AR BO BR BZ CL CO CR CU DO EC GT GY HN HT JM MX NI PA PE PR PY SR SV TT UY VE".split(" ");
const NORTH_AMERICA = ["US", "CA"];
const APAC = [...ASIA, ...ASIA_REST, ...OCEANIA];

const WORLDWIDE: string[] = [];
const GROUPS = new Map<string, string[]>([
  ...["anywhere", "anywhere in the world", "worldwide", "global"].map(
    (name) => [name, WORLDWIDE] as const,
  ),
  ...["eu", "european union"].map((name) => [name, EU] as const),
  ...["europe", "eea"].map((name) => [name, EUROPE] as const),
  ["emea", [...EUROPE, ...MIDDLE_EAST, ...AFRICA]],
  ["middle east", MIDDLE_EAST],
  ["africa", AFRICA],
  ...["apac", "asia pacific"].map((name) => [name, APAC] as const),
  ["asia", [...ASIA, ...ASIA_REST]],
  ["oceania", OCEANIA],
  ...["latam", "latin america"].map((name) => [name, LATIN_AMERICA] as const),
  ["north america", [...NORTH_AMERICA, "MX"]],
  ["americas", [...NORTH_AMERICA, ...LATIN_AMERICA]],
]);

const names = new Intl.DisplayNames("en", { type: "region" });
const COUNTRIES = new Map<string, string>([
  ...[...EUROPE, ...MIDDLE_EAST, ...AFRICA, ...APAC, ...LATIN_AMERICA, ...NORTH_AMERICA].map(
    (code) => [simple(names.of(code) ?? code), code] as const,
  ),
  ["usa", "US"],
  ["united states of america", "US"],
  ["us", "US"],
  ["uk", "GB"],
  ["united kingdom of great britain and northern ireland", "GB"],
  // The same name, after a list was split at its "and".
  ["united kingdom of great britain", "GB"],
  ["northern ireland", "GB"],
  ["uae", "AE"],
  ["turkey", "TR"],
  ["turkiye", "TR"],
  ["czech republic", "CZ"],
  ["the netherlands", "NL"],
  ["hong kong", "HK"],
  ["korea", "KR"],
  ["viet nam", "VN"],
  ["macau", "MO"],
  ["italia", "IT"],
]);

function simple(name: string) {
  return (
    name
      .normalize("NFKD")
      // Accents, the dots of "U.S.", and flags.
      .replace(/[\p{M}.\p{Regional_Indicator}]/gu, "")
      .replaceAll("&", "and")
      .toLowerCase()
      .trim()
      // "USA Only", "Moldova (Republic of)"
      .replace(/ only$| \(.*\)$/, "")
  );
}

const isKnown = (part: string) => GROUPS.has(part) || COUNTRIES.has(part);

const partsOf = (text: string) =>
  text
    .split(/[,;/|]/)
    .map(simple)
    // "Italy and Spain", but not "Bosnia and Herzegovina".
    .flatMap((part) => (isKnown(part) ? [part] : part.split(/\band\b/).map(simple)))
    .filter(Boolean);

/** Whether every part of a place means something to us. "Austin, USA" doesn't. */
export const isAllUnderstood = (text: string) =>
  partsOf(text).every((part) => part === "remote" || isKnown(part));

/**
 * The countries a free text such as "Italy, UK" or "EMEA" allows, as ISO codes. Empty means
 * worldwide. Null means that nothing in it was understood, which must not count as worldwide.
 */
export function eligibleCountriesIn(text: string): string[] | null {
  const all = partsOf(text);
  // "Remote" alone is open to all. In "Remote, USA" it says nothing about where.
  const parts = all.filter((part) => part !== "remote");
  if (all.length > 0 && parts.length === 0) return [];
  const found = parts.flatMap((part) => {
    const country = COUNTRIES.get(part);
    const countries = GROUPS.get(part) ?? (country ? [country] : null);
    return countries ? [countries] : [];
  });
  if (found.length === 0) return null;
  if (found.includes(WORLDWIDE)) return [];
  return [...new Set(found.flat())];
}
