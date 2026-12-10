// Quick add, Task S2: the emoji guessed for a new name, and the emoji sheet's
// search (docs/superpowers/specs/2026-12-10-quick-add-design.md § Emoji).
import { describe, expect, it } from "vitest";
import {
  EXPENSE_EMOJI_SET,
  EXPENSE_EMOJIS,
  type ExpenseEmoji,
} from "../domain/expense-emoji";
import * as shared from "../index";
import { guessEmoji, searchEmojis } from "./emoji-guess";

/** The set with the pressing's shirt, which the plan's example expects. */
const WITH_SHIRT: readonly ExpenseEmoji[] = [
  ...EXPENSE_EMOJI_SET,
  { emoji: "👔", keywords: ["pressing", "chemise", "costume"] },
];

describe("guessEmoji", () => {
  it("the first emoji whose keyword is a word of the name", () => {
    expect(guessEmoji("essence")).toBe("⛽");
    expect(guessEmoji("Pharmacie")).toBe("💊");
    expect(guessEmoji("Pressing", WITH_SHIRT)).toBe("👔");
  });

  // Contract change request: 👔 (pressing) isn't in EXPENSE_EMOJI_SET yet.
  it.todo("Pressing → 👔 with the shipped set");

  it("a word among others, case and accents ignored", () => {
    expect(guessEmoji("Boulangerie Paul")).toBe("🥖");
    expect(guessEmoji("  LA CAVE  ")).toBe("🍷");
    expect(guessEmoji("Vétérinaire du coin")).toBe("🐾");
  });

  it("an exact keyword wins over a prefix anywhere in the set", () => {
    // "the" (☕, early in the set) is a prefix of "theatre"; 🎭 has it exactly.
    expect(guessEmoji("Théâtre")).toBe("🎭");
    expect(guessEmoji("Théâtre du Rond-Point")).toBe("🎭");
  });

  it("a plural or a longer word still finds its keyword; so does a cut-short word", () => {
    expect(guessEmoji("Pharmacies")).toBe("💊");
    expect(guessEmoji("Pharma")).toBe("💊");
    expect(guessEmoji("Station-service")).toBe("⛽");
  });

  it("short words (de, la, le) guess nothing", () => {
    expect(guessEmoji("Chez Marie de Lyon")).toBeNull();
    expect(guessEmoji("le")).toBeNull();
  });

  it("no match, an empty or blank name: no emoji", () => {
    expect(guessEmoji("Xyz")).toBeNull();
    expect(guessEmoji("")).toBeNull();
    expect(guessEmoji("   ")).toBeNull();
  });

  it("always answers an emoji of the set, exactly as stored", () => {
    for (const name of ["Parking", "Salle de sport", "Lunettes"]) {
      const emoji = guessEmoji(name);
      expect(emoji).not.toBeNull();
      expect(EXPENSE_EMOJIS).toContain(emoji);
    }
    expect(guessEmoji("Parking")).toBe("🅿️");
  });
});

describe("searchEmojis", () => {
  it("matches keywords by prefix, in set order", () => {
    const found = searchEmojis("pai");
    expect(found).toContain("🥖");
    expect(found).toContain("🍞");
    expect(found.indexOf("🥖")).toBeLessThan(found.indexOf("🍞"));
  });

  it("an empty or blank query returns the whole set", () => {
    expect(searchEmojis("")).toEqual(EXPENSE_EMOJIS);
    expect(searchEmojis("   ")).toEqual(EXPENSE_EMOJIS);
  });

  it("case and accents ignored; every word of the query must match", () => {
    expect(searchEmojis("ÉLECTRICITÉ")).toEqual(["💡"]);
    expect(searchEmojis("boulangerie croi")).toEqual(["🥐"]);
    expect(searchEmojis("dejeuner")).toContain("🥐");
  });

  it("no match: nothing", () => {
    expect(searchEmojis("xyz")).toEqual([]);
  });

  it("is exported from @pocket/shared", () => {
    expect(shared.guessEmoji).toBe(guessEmoji);
    expect(shared.searchEmojis).toBe(searchEmojis);
  });
});
