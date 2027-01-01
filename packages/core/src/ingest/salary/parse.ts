import { annualEuro, inEuro, type Salary } from "./annual";

/** Raise it with every change below: the next run then reads the stored texts again (ADR 0025). */
export const SALARY_PARSER_VERSION = 1;

/** A salary in a text, and how many months' pay a year has, if it says so. */
export type ReadSalary = Salary & { payments: number | undefined };

const any = (...words: string[]) => `(?:${words.join("|")})`;
/** Not inside another word. `\b` won't do: it knows no accents, and sees none between "50" and "k". */
const word = (...words: string[]) => `(?<!\\p{L})${any(...words)}(?!\\p{L})`;
/** The patterns are few and the texts many, so each is compiled once. */
const compiled = new Map<string, RegExp>();
const compile = (pattern: string, flags: string) => {
  const key = `${flags} ${pattern}`;
  const known = compiled.get(key) ?? new RegExp(pattern, flags);
  compiled.set(key, known);
  return known;
};
const find = (pattern: string) => compile(pattern, "iu");
const findAll = (pattern: string) => compile(pattern, "giu");

const CODES = "EUR USD GBP CHF CAD AUD NZD SGD PLN SEK NOK DKK CZK HUF RON".split(" ");
const SYMBOLS: Record<string, string> = {
  "€": "EUR",
  euro: "EUR",
  euros: "EUR",
  "£": "GBP",
  $: "USD",
  us$: "USD",
  ca$: "CAD",
  c$: "CAD",
  a$: "AUD",
};
const CURRENCY = any("(?<!\\p{L})(?:us|ca|c|a)\\$", "[€$£]", word("euros?", ...CODES));
/** 35.000 · 35,000.00 · 35 000 · 35'000 · 40.5 · 1200 */
const NUMBER =
  "(?<![\\d.,])(?:\\d{1,3}(?:[.,'’ ]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)(?!\\d)";
const amount = (n: number) =>
  `(?<before${n}>${CURRENCY})?\\s*(?<number${n}>${NUMBER})(?<k${n}>\\s?(?:k|mila)(?!\\p{L}))?\\s*(?<after${n}>${CURRENCY})?`;
const AMOUNTS = findAll(
  `${amount(1)}(?:\\s*(?<between>[-–—−~/]|${word("to", "and", "ai?", "ed?", "fino a", "up to")})\\s*${amount(2)})?`,
);

const PAY = word(
  "salar(?:y|ies)|pay|payscale|wages?|compensation|remuneration|gross|(?:hourly|daily|day) rate",
  "ral|retribu\\p{L}+|stipend[io]|salario|compenso|lord[aio]|paga|tariffa|trattamento economico",
);
const RAL = word("ral");
/** Said of an offer, but of much else too: enough only for a range. */
const OFFER = word("offer|contract|offriamo|offerta|si offre|contratto|inquadramento|ccnl");
/** What else an amount can be. */
const NOT_PAY = word(
  "bonus(?:es)?|ote|on[- ]target|commissions?|sign[- ]?on|signing|referral|equity|stock|shares|options",
  "budget|allowance|stipend|voucher|reimburse\\p{L}*|benefits?|perks?|insurance|learning|training|401\\(?k\\)?",
  "fund(?:s|ed|ing)?|rais(?:e|ed|ing)|series [a-h]|round|seed|valu(?:ed|ation)|invest\\p{L}*|revenues?|arr|mrr|turnover",
  "customers?|clients?|sav(?:e|ed|es|ings?)|costs?|fees?|loans?|assets|transactions?|grants?|priz(?:e|es)|fines?",
  "relocation|deals?|quotas?|process\\p{L}*|platform|per (?:minute|second)",
  "premi[oa]?|provvigion[ei]|incentiv[oi]|mbo|welfare|buon[oi]|ticket|rimbors[oi]|formazione|indennità",
  "finanziament[oi]|raccolt[aoi]|fatturato|ricavi|valutazione|capitale|client[ei]|risparmi\\p{L}*|cost[oi]|prestit[oi]",
  "net|nett[aoi]",
);
/** Millions are never one person's pay. */
const MILLIONS = find(
  `^\\s?${any("m", "mm", "mln", "mio", "b", "bn", "mld", "million", "billion", "milion[ei]", "miliard[oi]")}(?!\\p{L})`,
);

const PERIODS = [
  ["hour", "hour(?:ly)?|hr|h|ora|orari[ao]"],
  ["day", "day|daily|giorno|giornalier[ao]|giornata|die"],
  ["week", "week(?:ly)?|settiman\\p{L}+"],
  ["month", "month(?:ly)?|mese|mensil[ei]|mensilmente"],
  ["year", "years?|yr|annum|annual(?:ly)?|yearly|p\\.? ?a\\.?|ral|ann[oi]|annu[aoi]e?|annual[ei]"],
] as const;
const PERIOD_WORDS = PERIODS.map(([period, words]) => [period, findAll(word(words))] as const);

/** Where the last match starts, or -1. */
const lastOf = (pattern: string, text: string) =>
  [...text.matchAll(findAll(pattern))].at(-1)?.index ?? -1;
const has = (pattern: string, text: string) => find(pattern).test(text);

const BEFORE = 90;
const AFTER = 45;
/** A line with little more than the amount says what it is by being there. */
const SHORT_LINE = 40;
/** An amount without a period is a year's from here on. */
const SURELY_A_YEAR = 10_000;
/** A day's pay, in euros. It isn't made into a year's, so those limits don't hold it. */
const DAY_LIMITS = { min: 50, max: 2_500 };

function numberOf(text: string, isThousands: boolean) {
  const grouped = /^\d{1,3}(?:[.,'’ ]\d{3})+/.exec(text)?.[0];
  const plain = grouped
    ? grouped.replace(/\D/g, "") + text.slice(grouped.length).replace(",", ".")
    : text.replace(",", ".");
  return Number(plain) * (isThousands ? 1_000 : 1);
}

function currencyOf(groups: Record<string, string | undefined>) {
  const said = [groups.after1, groups.after2, groups.before1, groups.before2].flatMap(
    (one) => one?.toLowerCase() ?? [],
  );
  // "$120,000 CAD": the code says more than the sign.
  const code = said.find((one) => CODES.includes(one.toUpperCase()));
  return code?.toUpperCase() ?? (said[0] && SYMBOLS[said[0]]);
}

/** The period that is named closest to the amount: after it first, as in "€30 an hour". */
function periodOf(before: string, after: string) {
  const named = PERIOD_WORDS.flatMap(([period, words]) => [
    ...[...after.matchAll(words)].map(({ index }) => ({ period, distance: index })),
    ...[...before.matchAll(words)].map(({ index }) => ({
      period,
      distance: AFTER + before.length - index,
    })),
  ]);
  return named.sort((a, b) => a.distance - b.distance)[0]?.period;
}

/**
 * The first salary that a job's text states, in English or Italian, before tax. It reads plain text, a line
 * for each paragraph. What could be something else, such as a bonus, a funding round or net pay, is left
 * out: no salary is better than a wrong one.
 */
export function readSalary(text: string): ReadSalary | null {
  const lines = text.replace(/[\u00a0\u2007\u2009\u202f]/g, " ").split("\n");
  for (const [at, line] of lines.entries()) {
    if (!/\d/.test(line)) continue;
    for (const match of line.matchAll(AMOUNTS)) {
      const salary = salaryOf(match, line, lines[at - 1] ?? "");
      if (salary) return { ...salary, payments: paymentsIn(line) };
    }
  }
  return null;
}

/** "14 mensilità" and the like. */
function paymentsIn(line: string) {
  const said = find(
    `(?<!\\d)(1[2-5])\\s*${any("mensilità", "mensilita", "months?['’]? (?:pay|salary)", "(?:monthly )?(?:payments|salaries|instal?lments)")}`,
  ).exec(line)?.[1];
  return said ? Number(said) : undefined;
}

function salaryOf(match: RegExpExecArray, line: string, heading: string): Salary | null {
  const groups = match.groups ?? {};
  const start = match.index;
  const end = start + match[0].length;
  const isMoney = groups.before1 ?? groups.after1 ?? groups.before2 ?? groups.after2;
  if (!isMoney && !has(RAL, line.slice(Math.max(0, start - BEFORE), end + AFTER))) return null;
  const sentence =
    line
      .slice(Math.max(0, start - BEFORE), start)
      .split(/[.;!?]\s/)
      .at(-1) ?? "";
  // "Salary range" on a line of its own, and the amount on the next.
  const before = (/\p{L}{3}/u.test(sentence) ? sentence : `${heading} ${sentence}`).slice(-BEFORE);
  const rest = line.slice(end, end + AFTER).split(/[.;!?](?:\s|$)/)[0] ?? "";
  if (MILLIONS.test(line.slice(end, end + AFTER))) return null;
  // What follows a "plus" is paid on top, and another amount has words of its own.
  const after =
    rest.split(find(`[+,(\\d]|${word("plus", "and", "con", "with", "più", "oltre", "ed?")}`))[0] ??
    "";

  const isRal = has(RAL, `${before} ${after}`);
  const currency = currencyOf(groups) ?? (isRal ? "EUR" : undefined);
  if (!currency) return null;
  const amounts = rangeOf(groups, before);
  if (!amounts) return null;

  if (has(NOT_PAY, after) || lastOf(NOT_PAY, before) > lastOf(PAY, before)) return null;
  const isRange = amounts.min !== null && amounts.max !== null;
  const isNamed =
    has(PAY, `${before} ${after}`) ||
    (isRange && (has(OFFER, before) || line.trim().length <= SHORT_LINE));
  if (!isNamed) return null;

  // "RAL 35.000 € per 14 mensilità" is a year's.
  const named = isRal ? "year" : periodOf(before, rest);
  const period = named ?? ((amounts.min ?? amounts.max ?? 0) >= SURELY_A_YEAR ? "year" : null);
  if (!period || period === "week") return null;
  const salary = { ...amounts, currency, period };
  if (period !== "day") return annualEuro(salary) && salary;
  const euros = inEuro(amounts.max ?? amounts.min ?? 0, currency) ?? 0;
  return euros >= DAY_LIMITS.min && euros <= DAY_LIMITS.max ? salary : null;
}

/** Both ends, or the one that is there: "up to 50k" has only the higher. */
function rangeOf(groups: Record<string, string | undefined>, before: string) {
  const { number1, number2, between = "" } = groups;
  if (!number1) return null;
  const first = numberOf(number1, groups.k1 !== undefined);
  const second = number2 ? numberOf(number2, groups.k2 !== undefined) : null;
  // "40-50k", "30/35.000" and "40k-50": both are thousands.
  const [low, high] = [
    (groups.k2 || (second ?? 0) >= SURELY_A_YEAR) && !groups.k1 && first < 1_000
      ? first * 1_000
      : first,
    second !== null && groups.k1 && !groups.k2 && second < 1_000 ? second * 1_000 : second,
  ];
  // "and" joins two ends only after "between".
  const isJoined =
    !/^(?:and|ed?)$/i.test(between) || has(`${word("between", "tra", "fra")}\\s*$`, before);
  if (high !== null && high >= low && isJoined) return { min: low, max: high };
  // The first number of "40-50k" says nothing when it isn't a range.
  const isMost = has(
    `${word("up to", "fino an?", "max(?:imum)?", "massimo", "massima")}[\\s:]*(?:di)?\\s*$`,
    before,
  );
  return isMost ? { min: null, max: low } : { min: low, max: null };
}
