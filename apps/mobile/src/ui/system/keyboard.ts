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
  /** 0 for a sheet with a cross in place of the handle. */
  handle?: number;
}): number {
  if (p.title === 0 || p.action === 0) return SHEET_CHROME;
  return (p.handle ?? SHEET_HANDLE) + p.title + p.action + p.padding;
}

/**
 * The space under a sheet's last row or button. Compose pads the sheet for
 * the navigation bar and lifts it onto the keyboard, so neither inset is
 * added here.
 */
export const SHEET_BOTTOM = space[4];

/**
 * The gap a full sheet keeps under the status bar. Compose pads a sheet for
 * the part of it under the status bar: one with no gap could stop anywhere
 * behind it, its corners over the status icons, at a new height each time.
 */
export const SHEET_TOP = space[2];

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

/**
 * What belongs to a sheet's field around its input (FieldFrame), kept in view
 * with it. `above`: one labelLarge line, `space.2` under it, and the
 * `space.1` the box keeps over the input. `below`: the box's own `space.1`,
 * the supporting line, and `space.1` clear of the button.
 */
export function fieldRoom(fontScale: number): { above: number; below: number } {
  return {
    above: type.labelLarge.lineHeight * fontScale + space[2] + space[1],
    below: supportingRoom(fontScale) + space[2],
  };
}

/** Closer than this is the same place (both ends round to pixels). */
const SAME = 0.5;

/**
 * The scroll offset that shows a sheet's focused field whole, with the room
 * around it (`fieldRoom`) inside the scroll area, or null when it shows so
 * already. `field.y` is its place in the content, which
 * scrolling doesn't change; `view` the scroll area's height. With less room
 * than that, the field stays whole; one taller than the area starts at its
 * top.
 */
export function revealOffset(p: {
  field: { y: number; height: number };
  view: number;
  offset: number;
  above: number;
  below: number;
}): number | null {
  const { y, height } = p.field;
  const least = y + height + p.below - p.view;
  const most = Math.max(0, y - p.above);
  if (least <= most) {
    if (p.offset < least - SAME) return least;
    if (p.offset > most + SAME) return most;
    return null;
  }
  // Too little room for the gaps: whole, between what there is. Taller than
  // the area: anywhere it fills it (Android scrolls it to the caret).
  const start = Math.max(0, Math.min(y, y + height - p.view));
  const end = Math.max(y, y + height - p.view);
  const target =
    height > p.view
      ? Math.max(y, Math.min(p.offset, end))
      : Math.max(start, Math.min(y, (least + most) / 2));
  return Math.abs(p.offset - target) <= SAME ? null : target;
}

type Measured = (x: number, y: number, width: number, height: number) => void;

/**
 * Scrolls `field` into view in its scroll view (`revealOffset`). Every figure
 * comes from React Native's layout, the offset too (how far the field sits
 * from its place in the content): the last scroll event's can be behind it,
 * and a target worked out from both left the field under the edge.
 */
export function revealField<Content>(p: {
  view: {
    getInnerViewRef: () => Content | null;
    measureInWindow: (done: Measured) => void;
    scrollTo: (to: { y: number; animated: boolean }) => void;
  } | null;
  field: {
    measureLayout: (within: Content, done: Measured) => void;
    measureInWindow: (done: Measured) => void;
  } | null;
  above: number;
  below: number;
}): void {
  const { view, field } = p;
  const content = view?.getInnerViewRef();
  if (!view || !field || !content) return;
  field.measureLayout(content, (_x, y, _w, height) =>
    view.measureInWindow((_vx, top, _vw, room) =>
      field.measureInWindow((_fx, at) => {
        const to = revealOffset({
          field: { y, height },
          view: room,
          offset: y - (at - top),
          above: p.above,
          below: p.below,
        });
        if (to !== null) view.scrollTo({ y: to, animated: true });
      }),
    ),
  );
}

/** Longer than Android's own scroll to a focused field (250 ms), and ours. */
const REVEAL_MS = 300;
const REVEAL_TRIES = 3;
/** How long a scroll no finger made may be Android's, opening the keyboard. */
const FOLLOW_MS = 3000;

/**
 * Calls `reveal` now, then again until the sheet has settled: just under a
 * second, and that long after each scroll (`moved`) in the first 3 seconds.
 * As its area shrinks for the keyboard, Android's ScrollView scrolls the
 * focused field in by itself, to the very edge; over our scroll, whichever
 * ended last won, so the field was whole one time and cut the next, and on a
 * busy phone Android's ends late. `cancel`: a finger on the list, the keyboard
 * going, the sheet closing.
 */
export function keepRevealed(reveal: () => void): {
  moved: () => void;
  cancel: () => void;
} {
  const until = Date.now() + FOLLOW_MS;
  let id: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  const check = () => {
    clearInterval(id);
    let left = REVEAL_TRIES;
    id = setInterval(() => {
      left -= 1;
      if (left <= 0) clearInterval(id);
      reveal();
    }, REVEAL_MS);
  };
  check();
  reveal();
  return {
    moved: () => {
      if (!stopped && Date.now() < until) check();
    },
    cancel: () => {
      stopped = true;
      clearInterval(id);
    },
  };
}

/**
 * The most a sheet's scroll area may take: the window, less the status bar
 * and the gap under it, the sheet's own chrome (handle, title, button) and whichever is taller at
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
    p.window - p.top - SHEET_TOP - p.chrome - Math.max(p.keyboard, p.bottom),
  );
}

/**
 * The most the content of a sheet that isn't a form may take (`InfoSheet`,
 * `AddSheet`): the space under the status bar, above the keyboard when it is
 * up, less the handle, the title (with what is pinned under it), the footer
 * and the bottom padding. `footer`: null when the sheet has none, 0 until it
 * is measured.
 */
export function infoSheetCap(p: {
  window: number;
  top: number;
  bottom: number;
  title: number;
  footer: number | null;
  keyboard?: number;
  handle?: number;
}): number {
  const measured = p.title > 0 && p.footer !== 0;
  return sheetMaxHeight({
    window: p.window,
    top: p.top,
    bottom: p.bottom,
    keyboard: p.keyboard ?? 0,
    chrome: measured
      ? (p.handle ?? SHEET_HANDLE) + p.title + (p.footer ?? 0) + SHEET_BOTTOM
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
