// The web app's emojis, all in one image: apps/web/src/ui/emoji/sprite.webp,
// from the 96 × 96 images build.mjs wrote for the phone, in EXPENSE_EMOJI_SET's
// order. The browser asks for the one file whatever a budget holds. Run by
// build.mjs, or alone after the set's order changes:
//
//   node scripts/emoji/sprite.mjs
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  SPRITE_CELL,
  SPRITE_COLUMNS,
  SPRITE_GAP,
  SPRITE_IMAGE,
} from "../../apps/web/src/ui/emoji/sprite.ts";
import { EXPENSE_EMOJIS } from "../../packages/shared/src/domain/expense-emoji.ts";
import { emojiFile } from "../../packages/shared/src/ui/emoji-file.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const fromWeb = createRequire(join(ROOT, "apps/web/package.json"));
const sharp = createRequire(fromWeb.resolve("next/package.json"))("sharp");
const IMAGES = join(ROOT, "apps/mobile/assets/emoji");
const OUT = join(ROOT, "apps/web/src/ui/emoji/sprite.webp");

const cells = await Promise.all(
  EXPENSE_EMOJIS.map(async (emoji, i) => ({
    input: await readFile(join(IMAGES, `${emojiFile(emoji)}.webp`)),
    left: (i % SPRITE_COLUMNS) * SPRITE_CELL + SPRITE_GAP,
    top: Math.floor(i / SPRITE_COLUMNS) * SPRITE_CELL + SPRITE_GAP,
  })),
);
for (const { input } of cells) {
  const { width, height } = await sharp(input).metadata();
  if (width !== SPRITE_IMAGE || height !== SPRITE_IMAGE)
    throw new Error(`an image isn't ${SPRITE_IMAGE} × ${SPRITE_IMAGE}`);
}
const webp = await sharp({
  create: {
    width: SPRITE_COLUMNS * SPRITE_CELL,
    height: Math.ceil(cells.length / SPRITE_COLUMNS) * SPRITE_CELL,
    channels: 4,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  },
})
  .composite(cells)
  // Under what shows at the 32 px an emoji is drawn at the largest; its edge
  // (the alpha) is kept whole.
  .webp({ quality: 92, alphaQuality: 100, smartSubsample: true, effort: 6 })
  .toBuffer();
await writeFile(OUT, webp);
console.log(
  `sprite: ${cells.length} images, ${Math.round(webp.length / 1024)} KB`,
);
