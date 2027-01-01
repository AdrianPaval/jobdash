import { syllables } from "@react-pdf/hyphenate/it";

/** More than the narrowest column takes in large type. */
const LONGEST = 24;

/**
 * Where a word may be cut at the end of a line. Italian words are cut between syllables. An address
 * or a name such as "TypeScript" is only cut when it is longer than a line may be, and then without
 * a hyphen, which would read as a part of it.
 */
export function cutWord(word: string, language: "en" | "it") {
  const isWord =
    /^[^\p{L}]*[\p{L}'’]+[^\p{L}]*$/u.test(word) && !/\p{Ll}\p{Lu}|[@/_\d]/u.test(word);
  if (isWord && language === "it") return syllables(word);
  if (word.length <= LONGEST) return [word];
  const pieces = word.match(/.{1,10}/gsu) ?? [word];
  return isWord ? pieces : pieces.map((string) => ({ string, hyphen: null }));
}
