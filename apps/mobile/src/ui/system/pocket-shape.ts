// The pocket shape's colors and curve (rebrand spec § Shape). The path itself
// is `pocketPath` from `@pocket/shared`, so web and Android draw the same arch.
import type { GroupColor } from "@pocket/tokens";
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
 * The bottom curve's depth: a square (or taller) gets the brand pocket's half circle; a
 * wide card a shallow arch (a third of its height at most), so it still holds
 * three lines of content.
 */
export function pocketDepth(
  width: number,
  height: number,
  depth?: number,
): number {
  if (depth !== undefined) return depth;
  if (height >= width) return width / 2;
  return Math.min(width / 2, height / 3);
}
