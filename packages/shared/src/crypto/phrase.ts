// The 12-word recovery phrase (BIP39, French list; design §6.1). Stub until
// the crypto lane's Task C2 (`@scure/bip39`).
import type { CryptoProvider } from "./types";

/** 12 words of the French list from 128 random bits, checksum valid. */
export function newPhrase(_p: CryptoProvider): string[] {
  throw new Error("not implemented");
}

/** The 16 bytes of entropy of 12 words, typed with or without accents; throws `PhraseError`. */
export function phraseEntropy(_words: string[]): Uint8Array {
  throw new Error("not implemented");
}

/** The list's words matching what was typed, accent- and case-insensitive; one word from four letters. */
export function matchWord(_input: string): string[] {
  throw new Error("not implemented");
}
