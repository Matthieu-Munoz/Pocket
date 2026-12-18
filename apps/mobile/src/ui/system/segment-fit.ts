// Whether segmented buttons fit on one row (pocket-controls § Segmented
// buttons: equal segments, one-line labels). A label is never ellipsized
// (10-accessibility § Text size and zoom). When a label and the check don't
// fit an equal share, the segments size to their content (`contentFits`);
// where the check fits neither way it drops: the fill and the checked state
// still mark the selected segment. When a label doesn't fit its share even
// without the check, the segments stack, as buttons that don't fit at a
// large font scale do (system-components § Dialogs).
import { size, space } from "@pocket/tokens";

/** What a segment needs beside its label: its padding and its borders. */
export const SEGMENT_PADDING = 2 * space[3] + 2 * size.fieldBorder;

/** With the check (or the option's icon) and its gap. */
export const SEGMENT_CHROME = SEGMENT_PADDING + size.iconInline + space[2];

function share(rowWidth: number, count: number): number {
  return rowWidth / count;
}

/**
 * Every label fits its equal share of `rowWidth` on one line, with its own
 * icon where it has one (`icons[i]`, which always keeps its slot); a check
 * may drop. Null until the row and every label are measured.
 */
export function segmentsFit(
  rowWidth: number,
  labelWidths: readonly (number | undefined)[],
  icons: readonly boolean[] = [],
): boolean | null {
  if (rowWidth <= 0 || labelWidths.some((w) => w === undefined)) return null;
  const each = share(rowWidth, labelWidths.length);
  return labelWidths.every(
    (w, i) => (w ?? 0) + (icons[i] ? SEGMENT_CHROME : SEGMENT_PADDING) <= each,
  );
}

/**
 * Sized to their content instead of sharing the row equally, every label fits
 * `rowWidth` on one line with the chosen one's check, whichever it is (G-25:
 * Add's three types on a 360dp screen). An option's own icon gives its slot
 * to the check. Null until the row and every label are measured.
 */
export function contentFits(
  rowWidth: number,
  labelWidths: readonly (number | undefined)[],
  icons: readonly boolean[] = [],
  /** The chosen one shows a check (web's segments); none on Android (FC-11). */
  withCheck = true,
): boolean | null {
  if (rowWidth <= 0 || labelWidths.some((w) => w === undefined)) return null;
  const slot = SEGMENT_CHROME - SEGMENT_PADDING;
  const check = !withCheck || labelWidths.every((_, i) => icons[i]) ? 0 : slot;
  const needed = labelWidths.reduce<number>(
    (sum, w, i) => sum + (w ?? 0) + SEGMENT_PADDING + (icons[i] ? slot : 0),
    check,
  );
  return needed <= rowWidth;
}

/**
 * A segment's label and the check fit its share of `rowWidth` among `count`
 * (1 when stacked). Null until measured.
 */
export function checkFits(
  rowWidth: number,
  count: number,
  labelWidth: number | undefined,
): boolean | null {
  if (rowWidth <= 0 || labelWidth === undefined) return null;
  return labelWidth + SEGMENT_CHROME <= share(rowWidth, count);
}
