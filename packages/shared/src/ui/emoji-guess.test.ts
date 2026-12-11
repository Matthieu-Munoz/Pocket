// Quick add, Task S2: the emoji guessed for a new name, and the emoji sheet's
// search (docs/superpowers/specs/2026-12-10-quick-add-design.md § Emoji).
import { describe, expect, it } from "vitest";
import { EXPENSE_EMOJIS } from "../domain/expense-emoji";
import type { Transaction } from "../domain/transactions";
import * as shared from "../index";
import { guessEmoji, recentEmojis, searchEmojis } from "./emoji-guess";

describe("guessEmoji", () => {
  it("the first emoji whose keyword is a word of the name", () => {
    expect(guessEmoji("essence")).toBe("⛽");
    expect(guessEmoji("Pharmacie")).toBe("💊");
    expect(guessEmoji("Pressing")).toBe("👔");
  });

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

describe("recentEmojis (the emoji sheet's Récents)", () => {
  it("the last 12 distinct emojis used, newest first; deleted rows don't count", () => {
    const row = (n: number, emoji: string | null, deleted = false) =>
      ({
        id: `01939a00-0000-7000-8000-${String(n).padStart(12, "0")}`,
        date: `2026-11-${String(n).padStart(2, "0")}`,
        createdAt: `2026-11-${String(n).padStart(2, "0")}T10:00:00.000Z`,
        emoji,
        deletedAt: deleted ? "2026-12-01T10:00:00.000Z" : null,
      }) as Transaction;
    const emojis = ["🥐", "🛒", "💊", "🍕", "⛽", "🎁", "🐶", "🚕", "🍷", "📚"];
    const txs = [
      ...emojis.map((e, i) => row(i + 1, e)),
      row(11, "🥐"),
      row(12, null),
      row(13, "👔", true),
      row(14, "🎬"),
      row(15, "🧺"),
      row(16, "☕"),
    ];
    expect(recentEmojis(txs)).toEqual([
      "☕",
      "🧺",
      "🎬",
      "🥐",
      "📚",
      "🍷",
      "🚕",
      "🐶",
      "🎁",
      "⛽",
      "🍕",
      "💊",
    ]);
  });
});
