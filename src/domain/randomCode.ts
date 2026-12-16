import * as Crypto from "expo-crypto";

/** No I, L, O or U: the entry screen reads those as 1, 1, 0 and V. */
const ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";

/**
 * A code that admits someone or signs an account in is a credential, so it
 * comes from the platform's cryptographic generator, not Math.random. Bytes at
 * or above the last whole multiple of the alphabet are dropped rather than
 * folded, so every character is equally likely.
 */
export async function randomCode(): Promise<string> {
  const limit = Math.floor(256 / ALPHABET.length) * ALPHABET.length;
  let code = "";

  while (code.length < 12) {
    const bytes = await Crypto.getRandomBytesAsync(32);

    for (const byte of bytes) {
      if (byte >= limit) {
        continue;
      }

      code += ALPHABET[byte % ALPHABET.length];

      if (code.length === 12) {
        break;
      }
    }
  }

  return code;
}
