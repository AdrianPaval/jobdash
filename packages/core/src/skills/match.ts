/** A word, with the signs that tell "C++" and "C#" from "C" and ".NET" from "net". */
const WORD = /(?:(?<![\p{L}\p{N}.])\.(?=net(?![\p{L}\p{N}])))?[\p{L}\p{N}\p{M}]+(?:\+\+|#)?/giu;
/** What may stand between two words of one name. Anything else, a comma or a new line, parts them. */
const WITHIN_NAME =
  /^(?:[ \t\u00a0]*[-‐‑–_/&'’.]?|[-‐‑–_/&'’.]?[ \t\u00a0]*|[ \t\u00a0]+[/&][ \t\u00a0]+)$/u;
/** "BI" is a skill, and the start of "bi-weekly" isn't. */
const TWO_LETTERS = /^\p{L}{2}$/u;
const SENTENCE_END = /^\.\s/u;

type Word = { key: string; start: number; end: number };

const wordsOf = (text: string): Word[] =>
  [...text.matchAll(WORD)].map(({ 0: word, index }) => ({
    key: word.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, ""),
    start: index,
    end: index + word.length,
  }));

/** What a name is looked up by: "Node.js", "NodeJS" and "node js" are all "nodejs" (ADR 0017). */
export const matchKey = (text: string) =>
  wordsOf(text)
    .map(({ key }) => key)
    .join("");

export const countWords = (text: string) => wordsOf(text).length;

/** Where the words of a name end within its key: 4 for "Node.js". */
function breaksOf(words: Word[]) {
  let length = 0;
  return words.slice(0, -1).map(({ key }) => (length += key.length));
}

export type Alias<Id> = { id: Id; alias: string; isAmbiguous?: boolean };
/** Most names say one skill. "Java Spring" says two. */
type Entry<Id> = { ids: Set<Id>; breaks: Set<number> };
export type Dictionary<Id> = { entries: Map<string, Entry<Id>>; maxWords: number };

/** Every name that can be read without knowing what the text is about. Ambiguous ones are left out. */
export function createDictionary<Id>(aliases: Alias<Id>[]): Dictionary<Id> {
  const entries = new Map<string, Entry<Id>>();
  let maxWords = 1;
  for (const { id, alias, isAmbiguous } of aliases) {
    if (isAmbiguous) continue;
    const words = wordsOf(alias);
    const key = matchKey(alias);
    if (!key) continue;
    const entry = entries.get(key) ?? { ids: new Set(), breaks: new Set() };
    entry.ids.add(id);
    for (const at of breaksOf(words)) entry.breaks.add(at);
    entries.set(key, entry);
    maxWords = Math.max(maxWords, words.length);
  }
  return { entries, maxWords };
}

export type Mention<Id> = { id: Id; mention: string };

/** Every name in a text, in order. The longest wins, and its words aren't read again. */
export function findNames<Id>({ entries, maxWords }: Dictionary<Id>, text: string): Mention<Id>[] {
  const words = wordsOf(text);
  const isJoined = (at: number) => {
    const gap = text.slice(words[at]?.end, words[at + 1]?.start);
    return WITHIN_NAME.test(gap) && !SENTENCE_END.test(gap);
  };
  const found: Mention<Id>[] = [];
  for (let from = 0; from < words.length; from++) {
    let to = from;
    while (to + 1 < words.length && to + 1 - from < maxWords && isJoined(to)) to++;
    for (; to >= from; to--) {
      const name = words.slice(from, to + 1);
      const entry = entries.get(name.map(({ key }) => key).join(""));
      // "as an a…" isn't Asana: words are joined only where the name itself has a break.
      if (!entry || !breaksOf(name).every((at) => entry.breaks.has(at))) continue;
      const mention = text.slice(name[0]?.start, name.at(-1)?.end);
      if (TWO_LETTERS.test(mention) && mention !== mention.toUpperCase()) continue;
      for (const id of entry.ids) found.push({ id, mention });
      from = to;
      break;
    }
  }
  return found;
}

/** What a text names, each once, with the words of its first mention. */
export function findMentions<Id>(dictionary: Dictionary<Id>, text: string): Mention<Id>[] {
  const first = new Map<Id, Mention<Id>>();
  for (const name of findNames(dictionary, text)) if (!first.has(name.id)) first.set(name.id, name);
  return [...first.values()];
}
