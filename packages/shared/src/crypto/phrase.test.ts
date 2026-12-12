import { validateMnemonic } from "@scure/bip39";
import { wordlist as french } from "@scure/bip39/wordlists/french.js";
import { describe, expect, it } from "vitest";
import { bytesToHex, hexToBytes } from "./bytes";
import { foldWord, matchWord, newPhrase, phraseEntropy } from "./phrase";
import { fixedRandom, node as p } from "./test-helpers";
import { PhraseError } from "./types";
import { CRYPTO_VECTORS as V } from "./vectors";

const nfc = (words: readonly string[]) => words.map((w) => w.normalize("NFC"));

function phraseError(words: string[]): PhraseError {
  try {
    phraseEntropy(words);
  } catch (e) {
    expect(e).toBeInstanceOf(PhraseError);
    return e as PhraseError;
  }
  throw new Error("no PhraseError");
}

describe("the recovery phrase", () => {
  it("newPhrase gives 12 words of the French list (composed, as shown), checksum valid", () => {
    const words = newPhrase(p);
    expect(words).toHaveLength(12);
    const list = new Set(nfc(french));
    expect(words.every((w) => list.has(w))).toBe(true);
    expect(words.every((w) => w === w.normalize("NFC"))).toBe(true);
    const bip39 = words.map((w) => w.normalize("NFKD")).join(" ");
    expect(validateMnemonic(bip39, french)).toBe(true);
    expect(newPhrase(p)).not.toEqual(words);
  });

  it("newPhrase from the vectors' entropy gives the vectors' words", () => {
    expect(newPhrase(fixedRandom(p, V.recovery.entropy))).toEqual(
      nfc(V.recovery.words),
    );
  });

  it("phraseEntropy round trip; the vectors' words give the vectors' entropy", () => {
    expect(bytesToHex(phraseEntropy([...V.recovery.words]))).toBe(
      V.recovery.entropy,
    );
    expect(bytesToHex(phraseEntropy(nfc(V.recovery.words)))).toBe(
      V.recovery.entropy,
    );
    const words = newPhrase(p);
    expect(newPhrase(fixedRandom(p, bytesToHex(phraseEntropy(words))))).toEqual(
      words,
    );
  });

  it("phraseEntropy takes words typed without accents, in capitals, with spaces", () => {
    const typed = V.recovery.words.map((w, i) =>
      i % 2 === 0
        ? ` ${foldWord(w).toUpperCase()} `
        : foldWord(w).replace(/^./, (c) => c.toUpperCase()),
    );
    expect(typed[1]).toBe("Degrafer");
    expect(bytesToHex(phraseEntropy(typed))).toBe(V.recovery.entropy);
  });

  it("phraseEntropy takes a word's first four letters, as the screen completes it", () => {
    const short = V.recovery.words.map((w) => foldWord(w).slice(0, 4));
    expect(bytesToHex(phraseEntropy(short))).toBe(V.recovery.entropy);
    // Three letters name more than one word.
    const three: string[] = [...V.recovery.words];
    three[4] = "det";
    expect(phraseError(three).index).toBe(4);
  });

  it("matchWord('ecole') and matchWord('ÉCOLE') give ['école']", () => {
    expect(matchWord("ecole")).toEqual(["école"]);
    expect(matchWord("ÉCOLE")).toEqual(["école"]);
    expect(matchWord("écol")).toEqual(["école"]);
    expect(matchWord(" Ecol ")).toEqual(["école"]);
    expect(matchWord("ecoles")).toEqual([]);
    expect(matchWord("")).toEqual([]);
    expect(matchWord("zzz")).toEqual([]);
    const ab = matchWord("ab");
    expect(ab.length).toBeGreaterThan(1);
    expect(ab.every((w) => foldWord(w).startsWith("ab"))).toBe(true);
  });

  it("the French list is unique without accents and on its first four letters", () => {
    // If this fails, the lane switches to the English list (design §6.1).
    expect(french).toHaveLength(2048);
    const folded = french.map(foldWord);
    expect(new Set(folded).size).toBe(2048);
    expect(new Set(folded.map((w) => w.slice(0, 4))).size).toBe(2048);
    expect(folded.every((w) => /^[a-z]+$/.test(w))).toBe(true);
  });

  it("a wrong checksum throws PhraseError with no index", () => {
    const words: string[] = [...V.recovery.words];
    words[11] = french[(V.recovery.wordIndices[11] + 1) % 2048] as string;
    const error = phraseError(words);
    expect(error.index).toBeNull();
    // Never the words in the message.
    expect(error.message).not.toContain("botte");
  });

  it("a word not in the list throws PhraseError with its index", () => {
    const words: string[] = [...V.recovery.words];
    words[7] = "anarchy";
    expect(phraseError(words).index).toBe(7);
    words[2] = "";
    expect(phraseError(words).index).toBe(2);
    expect(phraseError(words).message).not.toContain("anarchy");
  });

  it("not 12 words throws PhraseError: the missing word's index, or no index when there are more", () => {
    expect(phraseError(V.recovery.words.slice(0, 11)).index).toBe(11);
    expect(phraseError([...V.recovery.words, "botte"]).index).toBeNull();
  });

  it("the entropy is a fresh copy, never shared with a cache", () => {
    const a = phraseEntropy([...V.recovery.words]);
    a.fill(0);
    expect(bytesToHex(phraseEntropy([...V.recovery.words]))).toBe(
      V.recovery.entropy,
    );
    expect(hexToBytes(V.recovery.entropy)).toHaveLength(16);
  });
});
