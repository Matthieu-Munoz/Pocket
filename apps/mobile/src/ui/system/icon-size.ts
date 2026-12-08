// Android draws a Material Symbol as a font glyph, which the system font scale
// enlarges while its view keeps the asked size: at 200 % the glyph spills out
// and is cut. Icons keep their size at any font scale (the text next to them
// grows), so the glyph is asked smaller by the same factor.

/** The glyph size to ask for, so it fills `size` dp at `fontScale`. */
export function glyphSize(size: number, fontScale: number): number {
  if (!Number.isFinite(fontScale) || fontScale <= 0) return size;
  return size / fontScale;
}
