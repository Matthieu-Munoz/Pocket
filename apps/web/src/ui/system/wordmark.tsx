import { POCKET_GLYPH, WORDMARK } from "@pocket/shared";
import { cx } from "./cx";

/** Where a brand mark sits: the page, Encre on the page, or a brand surface. */
export type MarkTone = "onSurface" | "primary" | "onBrand";

const FILL: Record<MarkTone, string> = {
  onSurface: "fill-on-surface",
  primary: "fill-primary",
  onBrand: "fill-on-brand",
};

/**
 * "pocket", outlined from the brand paths: `onSurface`, Encre on the page,
 * or white on a brand surface (07-iconography § Wordmark; rebrand D32).
 */
export function Wordmark({
  className,
  tone = "onSurface",
  decorative = false,
}: {
  className?: string;
  tone?: MarkTone;
  decorative?: boolean;
}) {
  // The height comes from className when given (size utilities don't
  // override each other by their order in className).
  const classes = cx("w-auto", FILL[tone], className ?? "h-wordmark-sidebar");
  if (decorative) {
    return (
      <svg viewBox={WORDMARK.viewBox} className={classes} aria-hidden>
        <path d={WORDMARK.d} />
      </svg>
    );
  }
  return (
    <svg viewBox={WORDMARK.viewBox} className={classes} role="img">
      <title>Pocket</title>
      <path d={WORDMARK.d} />
    </svg>
  );
}

/** The glyph's two shapes: the highlighter bar, then the pocket under its seam. */
export function glyphParts(): [bar: string, pocket: string] {
  const cut = POCKET_GLYPH.d.indexOf("ZM") + 1;
  return [POCKET_GLYPH.d.slice(0, cut), POCKET_GLYPH.d.slice(cut)];
}

/**
 * The pocket glyph, in one color; with `bar`, the bar is Surligneur (on a
 * brand surface the mark keeps its yellow bar: rebrand § Iconography).
 */
export function PocketGlyph({
  className,
  tone = "primary",
  bar = false,
}: {
  className?: string;
  tone?: MarkTone;
  bar?: boolean;
}) {
  const [barPath, pocketPath] = glyphParts();
  return (
    <svg
      viewBox={POCKET_GLYPH.viewBox}
      aria-hidden
      className={cx(FILL[tone], className ?? "size-12")}
    >
      {bar ? (
        <>
          <path className="fill-tertiary-fixed" d={barPath} />
          <path d={pocketPath} />
        </>
      ) : (
        <path d={POCKET_GLYPH.d} />
      )}
    </svg>
  );
}
