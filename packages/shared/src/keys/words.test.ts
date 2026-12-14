import { describe, expect, it } from "vitest";
import { CRYPTO_VECTORS } from "../crypto/vectors";
import {
  checkVerifyWords,
  maskEmail,
  resolveWord,
  shownWord,
  verifyPositions,
  wordEntryErrors,
} from "./words";

const words = [
  "abeille",
  "gratuit",
  "lumière",
  "cactus",
  "dormir",
  "épine",
  "horloge",
  "lanterne",
  "opaque",
  "rivière",
  "sabot",
  "vortex",
];

describe("verifyPositions", () => {
  it("picks three distinct positions in ascending order", () => {
    const answers = [10, 2, 5];
    const picked = verifyPositions((n) => {
      expect(n).toBeGreaterThan(0);
      return (answers.shift() ?? 0) % n;
    });
    expect(picked).toEqual([2, 6, 10]);
  });

  it("always gives three within 0–11", () => {
    for (let i = 0; i < 50; i++) {
      const picked = verifyPositions((n) => Math.floor(Math.random() * n));
      expect(picked).toHaveLength(3);
      expect(new Set(picked).size).toBe(3);
      expect(picked.every((p) => p >= 0 && p < 12)).toBe(true);
      expect([...picked].sort((a, b) => a - b)).toEqual(picked);
    }
  });
});

describe("resolveWord", () => {
  it("takes a word with or without accents, in any case", () => {
    expect(resolveWord("école")).toBe("école");
    expect(resolveWord("ECOLE")).toBe("école");
    expect(resolveWord("  ecole ")).toBe("école");
  });

  it("completes from its first four letters", () => {
    expect(resolveWord("ecol")).toBe("école");
  });

  it("is null for fewer letters that several words share, or a word not in the list", () => {
    expect(resolveWord("eco")).toBeNull();
    expect(resolveWord("zzzzz")).toBeNull();
    expect(resolveWord("")).toBeNull();
  });
});

describe("shownWord", () => {
  it("composes the list's decomposed accents for display", () => {
    const decomposed = "épine";
    expect(shownWord(decomposed)).toBe("épine");
    expect(shownWord(decomposed).length).toBe(5);
  });
});

describe("checkVerifyWords", () => {
  it("marks each of the three fields right, wrong or empty", () => {
    const phrase = CRYPTO_VECTORS.recovery.words as readonly string[];
    const positions = [2, 6, 10];
    const typed = [phrase[2] as string, "zzzz", ""];
    expect(checkVerifyWords(phrase, positions, typed)).toEqual([
      "ok",
      "wrong",
      "wrong",
    ]);
  });

  it("accepts the four letters without accents", () => {
    const phrase = words.map((w) => w.normalize("NFKD"));
    expect(checkVerifyWords(phrase, [5], ["EPIN"])).toEqual(["ok"]);
  });
});

describe("wordEntryErrors", () => {
  it("names each typed word not in the list, and leaves empty fields alone", () => {
    expect(wordEntryErrors(["zzzzz", "", "ecole", "eco"])).toEqual([
      "zzzzz",
      null,
      null,
      "eco",
    ]);
  });
});

describe("maskEmail", () => {
  it("keeps the first letter and the domain", () => {
    expect(maskEmail("matthieu@gmail.com")).toBe("m•••@gmail.com");
    expect(maskEmail("a@b.fr")).toBe("a•••@b.fr");
  });
});
