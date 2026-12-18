// Large text (03-typography § Scaling, 10-accessibility § Text size and zoom).

/**
 * From 130 % font scale, a row that puts a label and an amount side by side
 * stacks the amount under the label instead of truncating either.
 */
export const STACK_AT_FONT_SCALE = 1.3;

/**
 * At 130 % or more. Android hands the scale over as a float: the system's
 * 130 % arrives as 1.2999999523…, so it's compared to the hundredth.
 */
export function stacksAt(fontScale: number): boolean {
  return scaleAtLeast(fontScale, STACK_AT_FONT_SCALE);
}

/**
 * From 170 %, Comptes' pot grid is one column (two from 130 %, three
 * below).
 */
export const ONE_COLUMN_AT_FONT_SCALE = 1.7;

/** `fontScale` at `threshold` or more, to the hundredth (Android's floats). */
export function scaleAtLeast(fontScale: number, threshold: number): boolean {
  return Math.round(fontScale * 100) >= Math.round(threshold * 100);
}

/**
 * A font size change (Phase 7, MK2), to the hundredth: Android's floats
 * (1.2999999523… for 130 %) aren't a change.
 */
export function fontScaleChanged(before: number, now: number): boolean {
  return Math.round(before * 100) !== Math.round(now * 100);
}

/**
 * When the root layout nudges React Native after a font size change: the
 * main activity has the root view measure again on its next frame
 * (plugins/font-scale.js), which hands the new scale to the layout, but the
 * text is laid out again only at the next commit. Twice, in case the first
 * lands before the measure.
 */
export const FONT_SCALE_RELAYOUT_MS = [100, 500] as const;

/**
 * A key for native (Compose) text that React Native's relayout doesn't
 * reach: the top app bar's title is mounted again at a new font size, not
 * left at the old one until a cold start (ledger MF-1).
 */
export function fontScaleKey(fontScale: number): string {
  return `font-${Math.round(fontScale * 100)}`;
}
