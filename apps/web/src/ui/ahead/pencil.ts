import type { CSSProperties } from "react";

/**
 * The pencil mark of a planned bar (08-data-viz § Pencil and ink in charts):
 * `pocket.pencilHatch` 45° lines, bottom-left to top-right, 1dp wide and
 * 4dp apart, no fill; the 1.5dp dashed `pocket.pencilLine` outline is the
 * element's border.
 */
export const PENCIL_HATCH: CSSProperties = {
  backgroundImage:
    "repeating-linear-gradient(135deg, var(--color-pencil-hatch) 0 1px, transparent 1px 5px)",
};

/** The pencil bar's outline (with PENCIL_HATCH as its background). */
export const PENCIL_OUTLINE =
  "border-(length:--spacing-stroke-object) border-dashed border-pencil-line";

/** `pocket.over` stripes on `pocket.overTrack`: spending past the plan. */
export const OVER_STRIPES: CSSProperties = {
  backgroundImage:
    "repeating-linear-gradient(135deg, var(--color-over) 0 1.5px, transparent 1.5px 5.5px)",
};

/** A fraction as a CSS percentage. */
export const pct = (fraction: number) => `${(fraction * 100).toFixed(3)}%`;
