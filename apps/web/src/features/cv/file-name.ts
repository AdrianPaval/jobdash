/** Letters that don't come apart into a plain one and its accent. */
const PLAIN: Record<string, string> = {
  ...{ ß: "ss", æ: "ae", œ: "oe", ø: "o", ł: "l", đ: "d", ð: "d", þ: "th", ı: "i" },
  ...{ Æ: "AE", Œ: "OE", Ø: "O", Ł: "L", Đ: "D", Ð: "D", Þ: "Th" },
};
const toPlain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\0-\x7F]/g, (letter) => PLAIN[letter] ?? letter)
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** "Alex-Rossi-CV-IT.pdf", by the full name or else by the CV's own, in letters every system takes. */
export function pdfFileName(fullName: string, cvName: string, language: "en" | "it") {
  const name = toPlain(fullName) || toPlain(cvName);
  return `${name && `${name}-`}CV-${language.toUpperCase()}.pdf`;
}
