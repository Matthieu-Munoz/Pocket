import { POCKET_GLYPH, WORDMARK } from "@pocket/shared";
import { cx } from "./cx";

/** "pocket", outlined from the brand paths; `onSurface`, never Encre (07-iconography § Wordmark). */
export function Wordmark({
  className,
  decorative = false,
}: {
  className?: string;
  decorative?: boolean;
}) {
  const classes = cx("h-wordmark-sidebar w-auto fill-on-surface", className);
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

/** The pocket glyph, in `primary` on the login screen. */
export function PocketGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox={POCKET_GLYPH.viewBox}
      aria-hidden
      className={cx("size-12 fill-primary", className)}
    >
      <path d={POCKET_GLYPH.d} />
    </svg>
  );
}
