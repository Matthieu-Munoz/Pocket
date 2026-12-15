// The sizes the keyboard changes (patterns § Keyboard and IME). Pure: the
// components read the live keyboard height (react-native-keyboard-controller)
// and the insets, and ask here what is left.
//
// Edge to edge, the keyboard's height covers the navigation bar: with the
// keyboard up, it takes the place of the bottom inset, never both.
import { size, space, type } from "@pocket/tokens";

/** A pinned bar's height and the bottom inset it pads for. */
type Bar = { bar: number; bottom: number };

/**
 * How far above the keyboard a screen's focused field ends: `space.4`, above
 * the pinned bar when the screen has one. The bar rides on the keyboard with
 * its bottom inset behind it, so only the rest of the bar counts. `below`:
 * room for the line under the field (supportingRoom), which the keyboard
 * aware scroll view doesn't see (round 2 item 4, _du mois_ under the bar).
 */
export function fieldClearance({
  bar,
  bottom,
  below = 0,
}: Bar & { below?: number }): number {
  return space[4] + below + Math.max(0, bar - bottom);
}

/**
 * The line under a field (supporting text or error, FieldFrame): `space.1`
 * and one bodySmall line at the font scale.
 */
export function supportingRoom(fontScale: number): number {
  return space[1] + type.bodySmall.lineHeight * fontScale;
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
 * What a sheet keeps around its scroll area (drag handle, title, button and
 * their spacing): the scroll area takes the rest.
 */
export const SHEET_CHROME = space[20] * 4;

/** Material 3's drag handle row: 4 high, 22 above and below, a 48dp target. */
export const SHEET_HANDLE = size.touchTarget;

/**
 * A sheet's chrome once its title and action (the button and anything with
 * it) are measured: they grow with the font scale. The estimate until then.
 */
export function sheetChrome(p: {
  title: number;
  action: number;
  padding: number;
}): number {
  if (p.title === 0 || p.action === 0) return SHEET_CHROME;
  return SHEET_HANDLE + p.title + p.action + p.padding;
}

/**
 * The space under a sheet's last row or button. Compose pads the sheet for
 * the navigation bar and lifts it onto the keyboard, so neither inset is
 * added here.
 */
export const SHEET_BOTTOM = space[4];

/** Material 3's widest modal sheet (`BottomSheetDefaults.SheetMaxWidth`). */
const SHEET_MAX_WIDTH = 640;

/**
 * A sheet's content width. `RNHostView` with `matchContents` vertical doesn't
 * bound it: with no width of its own the content is as wide as its widest
 * row, past the edge of the screen.
 */
export function sheetWidth(window: number): number {
  return Math.min(window, SHEET_MAX_WIDTH);
}

type Span = { y: number; height: number };

/**
 * The scroll offset that shows a sheet's focused field whole, `space.4`
 * clear of the scroll area's edges (both measured in the window), or null
 * when it shows so already.
 */
export function revealOffset(p: {
  field: Span;
  view: Span;
  offset: number;
}): number | null {
  const below =
    p.field.y + p.field.height + space[4] - (p.view.y + p.view.height);
  if (below > 0) return p.offset + below;
  const above = p.view.y - (p.field.y - space[4]);
  if (above > 0) return Math.max(0, p.offset - above);
  return null;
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

/**
 * The most the content of a sheet that isn't a form may take (`InfoSheet`):
 * the space under the status bar less the handle, the title (with what is
 * pinned under it), the footer and the bottom padding. `footer`: null when
 * the sheet has none, 0 until it is measured.
 */
export function infoSheetCap(p: {
  window: number;
  top: number;
  bottom: number;
  title: number;
  footer: number | null;
}): number {
  const measured = p.title > 0 && p.footer !== 0;
  return sheetMaxHeight({
    window: p.window,
    top: p.top,
    bottom: p.bottom,
    keyboard: 0,
    chrome: measured
      ? SHEET_HANDLE + p.title + (p.footer ?? 0) + SHEET_BOTTOM
      : SHEET_CHROME,
  });
}

/**
 * Whether a sheet that may rest half open expands for the keyboard: Compose
 * pads a half-open sheet's content for the keyboard without lifting the
 * sheet, which hid its field.
 */
export function sheetExpandsFor(p: {
  partial: boolean;
  keyboard: number;
}): boolean {
  return p.partial && p.keyboard > 0;
}
