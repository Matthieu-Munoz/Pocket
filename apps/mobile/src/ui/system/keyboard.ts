// The sizes the keyboard changes (patterns § Keyboard and IME). Pure: the
// components read the live keyboard height (react-native-keyboard-controller)
// and the insets, and ask here what is left.
//
// Edge to edge, the keyboard's height covers the navigation bar: with the
// keyboard up, it takes the place of the bottom inset, never both.
import { space } from "@pocket/tokens";

/** A pinned bar's height and the bottom inset it pads for. */
type Bar = { bar: number; bottom: number };

/**
 * How far above the keyboard a screen's focused field ends: `space.4`, above
 * the pinned bar when the screen has one. The bar rides on the keyboard with
 * its bottom inset behind it, so only the rest of the bar counts.
 */
export function fieldClearance({ bar, bottom }: Bar): number {
  return space[4] + Math.max(0, bar - bottom);
}

/**
 * The room a screen's scroll view adds at its end while the keyboard is up,
 * beyond the keyboard's height. Under a pinned bar the scroll view already
 * stops at the bar, and the keyboard covers the bar's bottom inset.
 */
export function keyboardExtraSpace({ bar, bottom }: Bar): number {
  return bar > 0 ? -bottom : 0;
}

/**
 * The most a sheet's scroll area may take: the window, less the status bar,
 * the sheet's own chrome (handle, title, button) and whichever is taller at
 * the bottom, the navigation bar or the keyboard.
 */
export function sheetMaxHeight(p: {
  window: number;
  top: number;
  bottom: number;
  chrome: number;
  keyboard: number;
}): number {
  return Math.max(
    0,
    p.window - p.top - p.chrome - Math.max(p.keyboard, p.bottom),
  );
}
