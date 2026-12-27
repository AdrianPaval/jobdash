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
  ...["anywhere", "worldwide", "global", "remote"].map((name) => [name, WORLDWIDE] as const),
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
  ["us", "US"],
  ["uk", "GB"],
  ["uae", "AE"],
  ["turkey", "TR"],
  ["turkiye", "TR"],
  ["czech republic", "CZ"],
  ["hong kong", "HK"],
  ["macau", "MO"],
  ["italia", "IT"],
]);

function simple(name: string) {
  return name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

/**
 * The countries a free text such as "Italy, UK" or "EMEA" allows, as ISO codes. Empty means
 * worldwide. Null means that nothing in it was understood, which must not count as worldwide.
 */
export function eligibleCountriesIn(text: string): string[] | null {
  const parts = text
    .split(/[,;/|]|\band\b/i)
    .map(simple)
    .filter(Boolean);
  const found = parts.flatMap((part) => {
    const country = COUNTRIES.get(part);
    const countries = GROUPS.get(part) ?? (country ? [country] : null);
    return countries ? [countries] : [];
  });
  if (found.length === 0) return null;
  if (found.includes(WORLDWIDE)) return [];
  return [...new Set(found.flat())];
}
