// Whether segmented buttons fit on one row (pocket-controls § Segmented
// buttons: equal segments, one-line labels). A label is never ellipsized
// (10-accessibility § Text size and zoom): when one doesn't fit its share of
// the row with the check beside it, the segments stack, as buttons that
// don't fit at a large font scale do (system-components § Dialogs).
import { size, space } from "@pocket/tokens";

/** What a segment needs beside its label: its padding, the check's slot and gap, its borders. */
export const SEGMENT_CHROME =
  2 * space[3] + size.iconInline + space[2] + 2 * size.fieldBorder;

/**
 * Every label, with the check, fits its equal share of `rowWidth` on one
 * line; null until the row and every label are measured.
 */
export function segmentsFit(
  rowWidth: number,
  labelWidths: readonly (number | undefined)[],
): boolean | null {
  if (rowWidth <= 0 || labelWidths.some((w) => w === undefined)) return null;
  const share = rowWidth / labelWidths.length;
  return labelWidths.every((w) => (w ?? 0) + SEGMENT_CHROME <= share);
}
