import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { EXPENSE_EMOJIS, emojiFile } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Emoji } from "./emoji";
import {
  SPRITE_CELL,
  SPRITE_COLUMNS,
  SPRITE_GAP,
  SPRITE_IMAGE,
  spritePlace,
} from "./sprite";

const html = (emoji: string, size = 20) =>
  renderToStaticMarkup(<Emoji emoji={emoji} size={size} />);

describe("Emoji (quick add § Emoji: Fluent 3D, the system font as fallback)", () => {
  it("an emoji of the set: its Fluent image, decorative, at the size asked", () => {
    const out = html("🛒", 24);
    expect(out).toContain('data-emoji="1f6d2"');
    expect(out).toContain('aria-hidden="true"');
    expect(out).toContain("width:24px;height:24px");
    // Not the emoji as text: the image is the emoji.
    expect(out).not.toContain("🛒");
  });

  it("the variation selector doesn't change the image", () => {
    expect(html("🅿️")).toContain('data-emoji="1f17f"');
    expect(html("🅿️")).toBe(html("🅿"));
  });

  it("names no file of its own: all are in the one the app always asks for", () => {
    for (const emoji of EXPENSE_EMOJIS)
      expect(html(emoji)).not.toMatch(/src=|url\(/);
  });

  it("an emoji with no image (an old row, a newer set): the system emoji as text", () => {
    const out = html("🦄", 20);
    expect(out).not.toContain("data-emoji");
    expect(out).toContain("🦄");
    expect(out).toContain('aria-hidden="true"');
    // Text sized like the image: 20px is 1.25rem.
    expect(out).toContain("font-size:1.25rem");
  });
});

describe("the sprite", () => {
  const count = EXPENSE_EMOJIS.length;

  it("a box of any size shows one image, whole", () => {
    const size = 24;
    const width = SPRITE_COLUMNS * SPRITE_CELL;
    const height = Math.ceil(count / SPRITE_COLUMNS) * SPRITE_CELL;
    for (const i of [0, 11, 12, count - 1]) {
      const { backgroundSize, backgroundPosition } = spritePlace(i, count);
      const [w = 0, h = 0] = backgroundSize.split(" ").map(Number.parseFloat);
      const [x = 0, y = 0] = backgroundPosition
        .split(" ")
        .map(Number.parseFloat);
      const scale = size / SPRITE_IMAGE;
      expect((w / 100) * size).toBeCloseTo(width * scale);
      expect((h / 100) * size).toBeCloseTo(height * scale);
      // What CSS makes of a position in %: that share of what doesn't fit.
      const left = (x / 100) * (size - width * scale);
      const top = (y / 100) * (size - height * scale);
      const column = i % SPRITE_COLUMNS;
      const row = Math.floor(i / SPRITE_COLUMNS);
      expect(left).toBeCloseTo(-(column * SPRITE_CELL + SPRITE_GAP) * scale);
      expect(top).toBeCloseTo(-(row * SPRITE_CELL + SPRITE_GAP) * scale);
    }
  });

  // node scripts/emoji/sprite.mjs draws it again when the set changes.
  it("holds the phone's image of each emoji of the set, in the set's order", async () => {
    const next = createRequire(import.meta.url).resolve("next/package.json");
    const sharp = createRequire(next)("sharp");
    const sprite = new URL("./sprite.webp", import.meta.url).pathname;
    const { data, info } = await sharp(
      await readFile(decodeURIComponent(sprite)),
    )
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([
      SPRITE_COLUMNS * SPRITE_CELL,
      Math.ceil(count / SPRITE_COLUMNS) * SPRITE_CELL,
    ]);
    const images = new URL("../../../../mobile/assets/emoji/", import.meta.url)
      .pathname;
    for (const [i, emoji] of EXPENSE_EMOJIS.entries()) {
      const image: Buffer = await sharp(
        await readFile(`${decodeURIComponent(images)}${emojiFile(emoji)}.webp`),
      )
        .ensureAlpha()
        .raw()
        .toBuffer();
      const left = (i % SPRITE_COLUMNS) * SPRITE_CELL + SPRITE_GAP;
      const top = Math.floor(i / SPRITE_COLUMNS) * SPRITE_CELL + SPRITE_GAP;
      let sum = 0;
      for (let y = 0; y < SPRITE_IMAGE; y++)
        for (let x = 0; x < SPRITE_IMAGE; x++) {
          const a = (y * SPRITE_IMAGE + x) * 4;
          const b = ((top + y) * info.width + left + x) * 4;
          const [mine = 0, its = 0] = [image[a + 3], data[b + 3]];
          for (let c = 0; c < 3; c++)
            sum +=
              Math.abs((image[a + c] ?? 0) * mine - (data[b + c] ?? 0) * its) /
              255;
        }
      // Out of 255, on average: the sprite is a lossy file of its own. Two
      // emoji of the set are over ten times as far apart.
      const apart = sum / (SPRITE_IMAGE * SPRITE_IMAGE * 3);
      expect(apart, emoji).toBeLessThan(2);
    }
  });
});
