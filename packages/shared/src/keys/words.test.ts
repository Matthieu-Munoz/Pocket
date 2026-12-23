import { describe, expect, it } from "vitest";
import { notInList } from "./copy";
import {
  completeWord,
  insertedText,
  maskEmail,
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

describe("insertedText", () => {
  it("is what one change added to a field", () => {
    expect(insertedText("", "abri zinc")).toBe("abri zinc");
    expect(insertedText("ab", "abri zincab")).toBe("ri zincab");
    expect(insertedText("abri", "abri ")).toBe(" ");
    expect(insertedText("abri", "abr")).toBe("");
  });
});

describe("maskEmail", () => {
  it("keeps the first letter and the domain", () => {
    expect(maskEmail("matthieu@gmail.com")).toBe("m•••@gmail.com");
    expect(maskEmail("a@b.fr")).toBe("a•••@b.fr");
  });
});
