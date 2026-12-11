import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { EXPENSE_EMOJIS, emojiFile } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Emoji } from "./emoji";

const html = (emoji: string, size = 20) =>
  renderToStaticMarkup(<Emoji emoji={emoji} size={size} />);

describe("Emoji (quick add § Emoji: Fluent 3D, the system font as fallback)", () => {
  it("an emoji of the set: its Fluent image, decorative, at the size asked", () => {
    const out = html("🛒", 24);
    expect(out).toMatch(/^<img /);
    expect(out).toContain('src="/emoji/1f6d2.webp"');
    expect(out).toContain('alt=""');
    expect(out).toContain('width="24"');
    expect(out).toContain('height="24"');
    // Not the emoji as text: the image is the emoji.
    expect(out).not.toContain("🛒");
  });

  it("the variation selector doesn't change the file", () => {
    expect(html("🅿️")).toContain('src="/emoji/1f17f.webp"');
  });

  it("an emoji with no image (an old row, a newer set): the system emoji as text", () => {
    const out = html("🦄", 20);
    expect(out).not.toContain("<img");
    expect(out).toContain("🦄");
    expect(out).toContain('aria-hidden="true"');
    // Text sized like the image: 20px is 1.25rem.
    expect(out).toContain("font-size:1.25rem");
  });

  it("every emoji of the set has its image under public/emoji", () => {
    const dir = fileURLToPath(
      new URL("../../../public/emoji/", import.meta.url),
    );
    const files = new Set(readdirSync(dir));
    const missing = EXPENSE_EMOJIS.filter(
      (e) => !files.has(`${emojiFile(e)}.webp`),
    );
    expect(missing).toEqual([]);
  });
});
