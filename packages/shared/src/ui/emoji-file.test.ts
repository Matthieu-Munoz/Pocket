import { describe, expect, it } from "vitest";
import { EXPENSE_EMOJIS } from "../domain/expense-emoji";
import { emojiFile } from "./emoji-file";

describe("emojiFile (quick add)", () => {
  it("names an emoji's image by its code points, U+FE0F dropped", () => {
    expect(emojiFile("🥐")).toBe("1f950");
    expect(emojiFile("🅿️")).toBe("1f17f");
    expect(emojiFile("🏋️")).toBe("1f3cb");
    expect(emojiFile("☕")).toBe("2615");
  });

  it("gives every emoji of the set its own file", () => {
    const files = EXPENSE_EMOJIS.map(emojiFile);
    expect(new Set(files).size).toBe(files.length);
  });
});
