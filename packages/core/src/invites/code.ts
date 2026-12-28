/** Crockford's base32: no I, L, O or U, so a code survives being read out. 32 symbols, 5 bits each. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const LENGTH = 20;

/** Random text in that alphabet. 256 is a multiple of 32, so every symbol is as likely. */
export const randomBase32 = (length: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => ALPHABET[byte % 32]).join(
    "",
  );

/** A new code of 100 random bits, in the form people see. */
export const newCode = () => randomBase32(LENGTH).replace(/.{5}(?=.)/g, "$&-");

/** What was meant by what was typed. */
const normalize = (typed: string) =>
  typed.toUpperCase().replace(/[\s-]/g, "").replace(/[IL]/g, "1").replaceAll("O", "0");

/** SHA-256 is enough: a code has too many random bits to guess, so a slow hash would add nothing. */
export async function hashCode(typed: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalize(typed)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
