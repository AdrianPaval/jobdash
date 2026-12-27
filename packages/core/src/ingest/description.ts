import { Parser } from "htmlparser2";
import sanitizeHtml from "sanitize-html";

const BLOCKS = ["p", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "pre"];
const TABLE = ["table", "thead", "tbody", "tr", "th", "td"];
const INLINE = ["a", "b", "strong", "i", "em", "u", "s", "code", "sub", "sup", "br", "hr"];

/**
 * Keeps the text and its simple formatting, and drops the rest: scripts with what is in them,
 * images, styles and every attribute but a link's address (ADR 0016).
 */
export const sanitizeDescription = (html: string) =>
  sanitizeHtml(html, {
    allowedTags: [...BLOCKS, ...TABLE, ...INLINE],
    allowedAttributes: { a: ["href", "rel", "target"] },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    transformTags: {
      h1: "h3",
      h2: "h3",
      a: (tagName, { href }) => ({
        tagName,
        attribs: {
          ...(href && { href }),
          rel: "nofollow noopener noreferrer",
          target: "_blank",
        },
      }),
    },
  }).trim();

/** The words alone, one line per paragraph or list item. */
export function plainText(html: string) {
  let text = "";
  const breaks = new Set([...BLOCKS, "tr", "br", "hr"]);
  const parser = new Parser({
    ontext: (part) => (text += part.replace(/\s+/g, " ")),
    onopentagname: (tag) => {
      if (breaks.has(tag)) text += "\n";
    },
    onclosetag: (tag) => {
      if (breaks.has(tag)) text += "\n";
      else if (tag === "td" || tag === "th") text += " ";
    },
  });
  parser.end(html);
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

export async function hashOf(...parts: string[]) {
  const bytes = new TextEncoder().encode(parts.join("\0"));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
