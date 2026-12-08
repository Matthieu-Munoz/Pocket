// Where a plain tooltip sits (system-components § Tooltips). Compose centres
// it on its anchor and, in this Material 3 version, lets it run off the
// screen edge (the Add button's _Ajouter une dépense_ at the start edge), so
// the anchor is shifted by the overflow to keep the tooltip space.2 inside.
import { size, space } from "@pocket/tokens";

/** The tooltip's width for a label of `textWidth`: padding space.2 each side, 200dp max. */
export function plainTooltipWidth(textWidth: number): number {
  return Math.min(textWidth + 2 * space[2], size.tooltipPlainMaxWidth);
}

/** How far to move the anchor so a tooltip centred on it stays on screen. */
export function tooltipShift({
  anchorX,
  anchorWidth,
  tipWidth,
  windowWidth,
  margin = space[2],
}: {
  anchorX: number;
  anchorWidth: number;
  tipWidth: number;
  windowWidth: number;
  margin?: number;
}): number {
  const left = anchorX + (anchorWidth - tipWidth) / 2;
  const max = windowWidth - margin - tipWidth;
  const placed = Math.max(margin, Math.min(left, max));
  return placed - left;
}
