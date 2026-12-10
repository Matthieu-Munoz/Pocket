// The sizes the keyboard changes (patterns § Keyboard and IME). Pure: the
// components read the live keyboard height (react-native-keyboard-controller)
// and the insets, and ask here what is left.
//
// Edge to edge, the keyboard's height covers the navigation bar: with the
// keyboard up, it takes the place of the bottom inset, never both.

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
