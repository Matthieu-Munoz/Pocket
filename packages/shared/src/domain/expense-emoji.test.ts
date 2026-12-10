import { describe, expect, it } from "vitest";
import { EXPENSE_EMOJIS, isExpenseEmoji } from "./expense-emoji";

describe("EXPENSE_EMOJIS (owner round, Settled point 2)", () => {
  it("holds 48 emojis, none twice", () => {
    expect(EXPENSE_EMOJIS).toHaveLength(48);
    expect(new Set(EXPENSE_EMOJIS).size).toBe(48);
  });

  it("starts with bread and ends with a baby, in grid order", () => {
    expect(EXPENSE_EMOJIS[0]).toBe("\u{1F956}");
    expect(EXPENSE_EMOJIS[47]).toBe("\u{1F476}");
  });

  it("matches an emoji exactly as stored, variation selector included", () => {
    expect(isExpenseEmoji("\u{1F6CD}\u{FE0F}")).toBe(true);
    expect(isExpenseEmoji("\u{1F6CD}")).toBe(false);
    expect(isExpenseEmoji("\u{1F48A}")).toBe(true);
    expect(isExpenseEmoji("\u{1F984}")).toBe(false);
  });
});
