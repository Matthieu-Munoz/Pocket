import { describe, expect, it } from "vitest";
import { amountMatches, matchRanges, splitMatches } from "./highlight";

describe("matchRanges", () => {
  it("finds the query, case and accents ignored", () => {
    expect(matchRanges("Vétérinaire", "veterinaire")).toEqual([[0, 11]]);
    expect(matchRanges("Ciné avec Léa", "LEA")).toEqual([[10, 13]]);
    expect(matchRanges("Resto", "")).toEqual([]);
    expect(matchRanges("Resto", "x")).toEqual([]);
  });

  it("finds every match, without overlap", () => {
    expect(matchRanges("aaa", "aa")).toEqual([[0, 2]]);
    expect(matchRanges("Courses, courses", "cours")).toEqual([
      [0, 5],
      [9, 14],
    ]);
  });

  it("keeps ligatures whole", () => {
    expect(matchRanges("Bœuf", "boeuf")).toEqual([[0, 4]]);
    expect(matchRanges("Bœuf", "oe")).toEqual([[1, 2]]);
  });
});

describe("matchRanges and emojis (owner round, item 4)", () => {
  /** True when `i` falls between the two halves of a surrogate pair. */
  const splitsPair = (text: string, i: number) =>
    i > 0 &&
    i < text.length &&
    /[\uD800-\uDBFF]/.test(text.charAt(i - 1)) &&
    /[\uDC00-\uDFFF]/.test(text.charAt(i));
  const whole = (text: string, query: string) =>
    matchRanges(text, query).every(
      ([s, e]) => !splitsPair(text, s) && !splitsPair(text, e),
    );

  it("finds the words around an emoji", () => {
    const text = "Café ☕ du coin";
    expect(matchRanges(text, "coin")).toEqual([[10, 14]]);
    expect(whole(text, "coin")).toBe(true);
    const pill = "Pharmacie 💊 de garde";
    expect(matchRanges(pill, "garde")).toEqual([[16, 21]]);
    expect(matchRanges(pill, "pharm")).toEqual([[0, 5]]);
  });

  it("an emoji in the query matches it whole, never half of it", () => {
    const pill = "Pharmacie 💊 de garde";
    expect(matchRanges(pill, "💊")).toEqual([[10, 12]]);
    expect(whole(pill, "💊")).toBe(true);
    // Even half a pair marks the whole emoji, never cutting it in two.
    expect(matchRanges(pill, "\uD83D")).toEqual([[10, 12]]);
    // Its variation selector stays with it.
    const bag = "Soldes 🛍️ hiver";
    expect(matchRanges(bag, "🛍")).toEqual([[7, 10]]);
    expect(matchRanges(bag, "hiver")).toEqual([[11, 16]]);
  });

  it("a decomposed accent folds as one letter", () => {
    expect(matchRanges("Café du coin", "cafe")).toEqual([[0, 5]]);
  });
});

describe("splitMatches", () => {
  it("cuts the text into plain and matched parts", () => {
    expect(splitMatches("Ciné avec Léa", "lea")).toEqual([
      { text: "Ciné avec ", match: false },
      { text: "Léa", match: true },
    ]);
    expect(splitMatches("Resto", "")).toEqual([
      { text: "Resto", match: false },
    ]);
  });
});

describe("amountMatches", () => {
  it("reads the query as an amount the way the server does", () => {
    expect(amountMatches(1290, "12,9")).toBe(true);
    expect(amountMatches(-1290, "12.90")).toBe(true);
    expect(amountMatches(1299, "12")).toBe(true);
    expect(amountMatches(1300, "12")).toBe(false);
    expect(amountMatches(1290, "resto")).toBe(false);
  });
});
