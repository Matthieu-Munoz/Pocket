// The pocket shape's colors and curve (rebrand spec § Shape). The path itself
// is `pocketPath` from `@pocket/shared`, so web and Android draw the same arch.
import { brandPocket } from "@pocket/shared";
import { corner, type GroupColor } from "@pocket/tokens";
import type { Theme } from "../theme-map";

export type PocketTone = "brand" | "object" | GroupColor;

export type ToneColors = {
  fill: string;
  /** Text and icons on the pocket. */
  content: string;
  /** Secondary text and pencil amounts on the pocket. */
  contentPencil: string;
};

export function toneColors(
  tone: PocketTone,
  theme: Pick<Theme, "colors" | "pocket" | "group">,
): ToneColors {
  if (tone === "brand")
    return {
      fill: theme.pocket.brand,
      content: theme.pocket.onBrand,
      contentPencil: theme.pocket.brandPencil,
    };
  if (tone === "object")
    return {
      fill: theme.pocket.object,
      content: theme.colors.onSurface,
      contentPencil: theme.colors.onSurfaceVariant,
    };
  const g = theme.group(tone);
  return { fill: g.fill, content: g.onFill, contentPencil: g.onFill };
}

/**
 * The bottom curve's depth (05-shape-elevation § Drawing it): a square (or
 * taller) gets the brand pocket's half circle; a wide card a shallow arch,
 * a quarter of its height, so it still holds three lines of content.
 */
export function pocketDepth(
  width: number,
  height: number,
  depth?: number,
): number {
  if (depth !== undefined) return depth;
  if (height >= width) return brandPocket(width).depth;
  return Math.min(width / 2, height / 4);
}

/** The top corners: the brand pocket's on a square, `corner.large` on a card. */
export function pocketTopRadius(
  width: number,
  height: number,
  topRadius?: number,
): number {
  if (topRadius !== undefined) return topRadius;
  return height >= width ? brandPocket(width).topRadius : corner.large;
}
