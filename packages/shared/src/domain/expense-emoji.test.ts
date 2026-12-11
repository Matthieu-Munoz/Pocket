import { describe, expect, it } from "vitest";
import { searchKey } from "../format";
import {
  EXPENSE_EMOJI_SET,
  EXPENSE_EMOJIS,
  isExpenseEmoji,
} from "./expense-emoji";

/** The owner round's 48, in their grid order: they stay first (stored rows use them). */
const OWNER_ROUND = [
  "🥖",
  "🥐",
  "☕",
  "🍕",
  "🍔",
  "🥗",
  "🍺",
  "🍷",
  "🛒",
  "🛍️",
  "👕",
  "👟",
  "🎁",
  "💐",
  "📦",
  "🧴",
  "💊",
  "🩺",
  "🦷",
  "👓",
  "💇",
  "🧼",
  "🏋️",
  "⚽",
  "⛽",
  "🚗",
  "🅿️",
  "🚆",
  "🚌",
  "🚲",
  "✈️",
  "🚕",
  "🏠",
  "🔧",
  "🪴",
  "🛋️",
  "💡",
  "🧹",
  "📱",
  "💻",
  "🎬",
  "🎮",
  "📚",
  "🎵",
  "🎟️",
  "🐶",
  "🐱",
  "👶",
];

describe("EXPENSE_EMOJI_SET (quick add)", () => {
  it("holds between 140 and 160 emojis, none twice", () => {
    expect(EXPENSE_EMOJI_SET.length).toBeGreaterThanOrEqual(140);
    expect(EXPENSE_EMOJI_SET.length).toBeLessThanOrEqual(160);
    expect(new Set(EXPENSE_EMOJIS).size).toBe(EXPENSE_EMOJIS.length);
  });

  it("starts with the owner round's 48, in their order", () => {
    expect(EXPENSE_EMOJIS.slice(0, 48)).toEqual(OWNER_ROUND);
  });

  it("gives every emoji at least two keywords, in search form", () => {
    for (const { emoji, keywords } of EXPENSE_EMOJI_SET) {
      expect(keywords.length, emoji).toBeGreaterThanOrEqual(2);
      for (const k of keywords) expect(searchKey(k), emoji).toBe(k);
    }
  });

  it("lists EXPENSE_EMOJIS in the set's order", () => {
    expect(EXPENSE_EMOJIS).toEqual(EXPENSE_EMOJI_SET.map((e) => e.emoji));
  });

  it("matches an emoji exactly as stored, variation selector included", () => {
    expect(isExpenseEmoji("\u{1F6CD}\u{FE0F}")).toBe(true);
    expect(isExpenseEmoji("\u{1F6CD}")).toBe(false);
    expect(isExpenseEmoji("\u{1F48A}")).toBe(true);
    expect(isExpenseEmoji("\u{1F984}")).toBe(false);
  });
});
