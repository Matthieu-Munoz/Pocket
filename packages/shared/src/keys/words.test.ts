import { describe, expect, it } from "vitest";
import { notInList } from "./copy";
import {
  completeWord,
  maskEmail,
  pasteOver,
  pasteWords,
  resolveWord,
  shownWord,
  wordEntryErrors,
} from "./words";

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
  it("names each typed word not in the list, and says a blank field is blank (B3)", () => {
    expect(wordEntryErrors(["zzzzz", " ", "ecole", "eco"])).toEqual([
      notInList("zzzzz"),
      "Les 4 premières lettres suffisent.",
      null,
      notInList("eco"),
    ]);
  });
});

describe("completeWord", () => {
  it("completes a word of the list as the field is left", () => {
    expect(completeWord("ecol")).toBe("école");
    expect(completeWord(" ABEI ")).toBe("abeille");
  });

  it("leaves what it can't complete as it was typed", () => {
    expect(completeWord("eco")).toBe("eco");
    expect(completeWord("zzzzz")).toBe("zzzzz");
    expect(completeWord("")).toBe("");
  });
});

describe("pasteWords", () => {
  const empty = Array.from({ length: 12 }, () => "");
  const twelve = Array.from({ length: 12 }, (_, i) => `zz${"abcdefghijkl"[i]}`);

  it("fills the 12 fields from one text, whatever separates the words", () => {
    expect(pasteWords(empty, 0, twelve.join(" "))).toEqual(twelve);
    expect(pasteWords(empty, 0, twelve.join("\n"))).toEqual(twelve);
    expect(
      pasteWords(empty, 0, twelve.map((w, i) => `${i + 1}. ${w}`).join(", ")),
    ).toEqual(twelve);
  });

  it("fills from the field pasted into, and leaves the others", () => {
    const typed = ["abri", ...empty.slice(1)];
    expect(pasteWords(typed, 10, "école épine zinc")).toEqual([
      "abri",
      ...empty.slice(2, 11),
      "école",
      "épine",
    ]);
  });

  it("keeps an accent written as its own mark in its word, and completes from four letters", () => {
    expect(pasteWords(empty, 0, "e\u0301cole abei")?.slice(0, 2)).toEqual([
      "école",
      "abeille",
    ]);
  });

  it("is null for one word or none: the field takes it as typed", () => {
    expect(pasteWords(empty, 0, " abeille ")).toBeNull();
    expect(pasteWords(empty, 0, "1.")).toBeNull();
  });
});

describe("pasteOver (Android: the field's new text, not what was pasted)", () => {
  const twelve =
    "abeille zeste école abandon abeille zeste école abandon abeille zeste école abeille";
  const field = (value: string) => [
    value,
    ...Array.from({ length: 11 }, () => ""),
  ];
  const first = (value: string, after: string, n: number) =>
    pasteOver(field(value), 0, after)?.slice(0, n);

  it("a paste over the whole field keeps every word, whatever it held", () => {
    const four = ["abeille", "zeste", "école", "abandon"];
    for (const held of ["", "a", "ab", "abeille", "abandon", "zeste"]) {
      expect(first(held, "abeille zeste école abandon", 4)).toEqual(four);
    }
  });

  it("the whole phrase pasted again over the first field shifts nothing", () => {
    const words = twelve.split(" ");
    expect(pasteOver(words, 0, twelve)).toEqual(words);
  });

  it("the whole phrase pasted after a word already there replaces it", () => {
    const words = twelve.split(" ");
    const listed = words.map((w, i) => `${i + 1}. ${w}`).join(" ");
    expect(pasteOver(field("zeste"), 0, `zeste${listed}`)).toEqual(words);
    expect(pasteOver(field("zeste "), 0, `zeste ${twelve}`)).toEqual(words);
  });

  it("a paste at the end or the start keeps the word already there", () => {
    expect(first("abeille", "abeille zeste école", 3)).toEqual([
      "abeille",
      "zeste",
      "école",
    ]);
    expect(first("zeste", "abeille école zeste", 3)).toEqual([
      "abeille",
      "école",
      "zeste",
    ]);
  });

  it("letters stuck to a pasted word are left out of it", () => {
    expect(first("ab", "ababeille zeste", 2)).toEqual(["abeille", "zeste"]);
  });

  it("a word that isn't in the list stays, for its field to say so", () => {
    expect(first("zzzz", "zzzz zeste école", 3)).toEqual([
      "zzzz",
      "zeste",
      "école",
    ]);
  });

  it("is null while typing, for one word, and when letters go", () => {
    expect(pasteOver(field("abeille"), 0, "abeille ")).toBeNull();
    expect(pasteOver(field("abeille "), 0, "abeille z")).toBeNull();
    expect(pasteOver(field("abeille"), 0, "abeill")).toBeNull();
    expect(pasteOver(field(""), 0, "abeille")).toBeNull();
  });
});

describe("maskEmail", () => {
  it("keeps the first letter and the domain", () => {
    expect(maskEmail("matthieu@gmail.com")).toBe("m•••@gmail.com");
    expect(maskEmail("a@b.fr")).toBe("a•••@b.fr");
  });
});
