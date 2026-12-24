// Where each emoji is in sprite.webp (scripts/emoji/sprite.mjs draws it from
// the same numbers). In image pixels. Pure.

/** One emoji's image. */
export const SPRITE_IMAGE = 96;
/** Clear pixels around it, so a scaled one never shows its neighbour. */
export const SPRITE_GAP = 4;
export const SPRITE_CELL = SPRITE_IMAGE + 2 * SPRITE_GAP;
export const SPRITE_COLUMNS = 12;

/** The `index`-th of `count` emojis as a CSS background, for a square box of any size. */
export function spritePlace(index: number, count: number) {
  const width = SPRITE_COLUMNS * SPRITE_CELL;
  const height = Math.ceil(count / SPRITE_COLUMNS) * SPRITE_CELL;
  const at = (cell: number, side: number) =>
    `${((cell * SPRITE_CELL + SPRITE_GAP) / (side - SPRITE_IMAGE)) * 100}%`;
  return {
    backgroundSize: `${(width / SPRITE_IMAGE) * 100}% ${(height / SPRITE_IMAGE) * 100}%`,
    backgroundPosition: `${at(index % SPRITE_COLUMNS, width)} ${at(Math.floor(index / SPRITE_COLUMNS), height)}`,
  };
}
