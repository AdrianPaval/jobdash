import { randomBase32 } from "../random";

const LENGTH = 20;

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
