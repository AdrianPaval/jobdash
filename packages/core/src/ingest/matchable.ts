/** Text reduced to what two spellings of the same thing share: no case, accents or punctuation. */
export const matchable = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\p{M}.'’]/gu, "")
    .replace(/[^\p{L}\p{N}+#]+/gu, " ")
    .trim();

const LEGAL_FORMS = new Set(
  "inc llc ltd limited plc corp corporation gmbh ag sa sas srl srls spa bv nv ab oy aps".split(" "),
);

/** What companies are matched on: "Fiordo S.r.l." and "FIORDO" are one company. */
export function companyKey(name: string) {
  const words = matchable(name).split(" ");
  while (words.length > 1 && LEGAL_FORMS.has(words.at(-1) ?? "")) words.pop();
  return words.join(" ") || name.trim().toLowerCase();
}

/** The same opening at one company, wherever it is: insights count these once (ADR 0025). */
export const requisitionKeyOf = (nameKey: string, title: string) =>
  `${nameKey}|${matchable(title)}`;
