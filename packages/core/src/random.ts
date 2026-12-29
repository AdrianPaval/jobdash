/** Crockford's base32: no I, L, O or U, so it survives being read out. 32 symbols, 5 bits each. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Random text in that alphabet. 256 is a multiple of 32, so every symbol is as likely. */
export const randomBase32 = (length: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => ALPHABET[byte % 32]).join(
    "",
  );
