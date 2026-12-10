import { EXPENSE_EMOJIS } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmojiPicker, emojiButtonLabel, nextEmojiCell } from "./emoji-picker";

const N = EXPENSE_EMOJIS.length;

describe("nextEmojiCell (add.md § Accessibility, web keyboard)", () => {
  // Cell 0 is _Aucun émoji_, then the set's emojis, 8 per row.
  it("left and right move one cell, stopping at the ends", () => {
    expect(nextEmojiCell("ArrowRight", 0, N, 8)).toBe(1);
    expect(nextEmojiCell("ArrowRight", 5, N, 8)).toBe(6);
    expect(nextEmojiCell("ArrowLeft", 1, N, 8)).toBe(0);
    expect(nextEmojiCell("ArrowLeft", 0, N, 8)).toBe(0);
    expect(nextEmojiCell("ArrowRight", N, N, 8)).toBe(N);
  });

  it("up and down move a row; Aucun émoji sits above the first row", () => {
    expect(nextEmojiCell("ArrowDown", 0, N, 8)).toBe(1);
    expect(nextEmojiCell("ArrowDown", 3, N, 8)).toBe(11);
    expect(nextEmojiCell("ArrowUp", 11, N, 8)).toBe(3);
    expect(nextEmojiCell("ArrowUp", 3, N, 8)).toBe(0);
    expect(nextEmojiCell("ArrowUp", 0, N, 8)).toBe(0);
    // The last row stays put going down.
    expect(nextEmojiCell("ArrowDown", N - 2, N, 8)).toBe(N - 2);
    // Six columns (narrow windows).
    expect(nextEmojiCell("ArrowDown", 3, N, 6)).toBe(9);
  });

  it("Home and End; other keys are not the grid's", () => {
    expect(nextEmojiCell("Home", 20, N, 8)).toBe(0);
    expect(nextEmojiCell("End", 2, N, 8)).toBe(N);
    expect(nextEmojiCell("a", 2, N, 8)).toBeNull();
    expect(nextEmojiCell("Enter", 2, N, 8)).toBeNull();
  });
});

describe("EmojiPicker", () => {
  it("the button is spoken Choisir un émoji, then Changer l’émoji", () => {
    expect(emojiButtonLabel(null)).toBe("Choisir un émoji");
    expect(emojiButtonLabel("💊")).toBe("Changer l’émoji");
  });

  it("a popover titled Émoji: Aucun émoji then the set's emojis, as radios", () => {
    const html = renderToStaticMarkup(
      <EmojiPicker value="💊" onChange={() => {}} />,
    );
    expect(html).toContain('aria-label="Changer l’émoji"');
    expect(html).toContain('popover="auto"');
    expect(html).toContain(">Émoji<");
    const radios = [...html.matchAll(/role="radio"/g)];
    expect(radios).toHaveLength(N + 1);
    expect(html).toContain(">Aucun émoji<");
    // Each emoji is spoken as itself; the chosen one is checked.
    expect(html).toContain('aria-label="💊" aria-checked="true"');
    expect(html).toContain('aria-label="🛍️" aria-checked="false"');
    // The trigger previews the row: the emoji's Fluent image in the dashed avatar.
    expect(html.indexOf("/emoji/1f48a.webp")).toBeGreaterThan(-1);
    expect(html.indexOf("/emoji/1f48a.webp")).toBeLessThan(
      html.indexOf('popover="auto"'),
    );
  });

  it("with none chosen the button shows more_horiz and Aucun émoji is checked", () => {
    const html = renderToStaticMarkup(
      <EmojiPicker value={null} onChange={() => {}} />,
    );
    expect(html).toContain('aria-label="Choisir un émoji"');
    expect(html).toContain("more_horiz");
    expect(html).toMatch(/aria-checked="true"[^>]*>(<[^>]+>)*Aucun émoji/);
  });
});
