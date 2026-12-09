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
  return Math.round(fontScale * 100) >= Math.round(STACK_AT_FONT_SCALE * 100);
}
