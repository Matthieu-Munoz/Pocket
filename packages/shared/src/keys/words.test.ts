import { describe, expect, it } from "vitest";
import { maskEmail, resolveWord, shownWord, wordEntryErrors } from "./words";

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
