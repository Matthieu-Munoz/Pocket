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
