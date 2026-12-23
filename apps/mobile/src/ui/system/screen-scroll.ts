// The screen's scroll, shared with what it holds (Screen.tsx provides it):
// its offset, the dock's padding, the scroll view and the pinned bar. Kept
// apart from Screen.tsx so what reads it (and its tests) need not pull in
// the screen's native top bar.
import {
  createContext,
  type RefObject,
  useCallback,
  useContext,
  useRef,
} from "react";
import type { HostInstance, ScrollViewInstance } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { revealBy } from "./reveal-by";
import { useReducedMotion } from "./useReducedMotion";

export type ScreenScroll = {
  scrollY: SharedValue<number>;
  /** The tab's content bottom padding, or null off the tabs. */
  bottomPadding: number | null;
  /** The main scroll view, for the dock's reselect. */
  scroller: { current: ScrollViewInstance | null };
  /** The pinned bar's height (`BottomBar`), 0 when the screen has none. */
  bar: number;
  setBar: (height: number) => void;
};

export const ScreenScrollContext = createContext<ScreenScroll | null>(null);

/** A sheet's own scroll (`FormSheet`): the screen's is behind it. */
export type SheetScroll = {
  view: RefObject<ScrollViewInstance | null>;
  /** How far it is scrolled now. */
  offset: RefObject<number>;
  /** The tallest its area gets: it hugs its fields until then. */
  most: number;
};

export const SheetScrollContext = createContext<SheetScroll | null>(null);

/** What `useRevealAboveDock` measures: a host view's window place. */
export type Measurable = {
  measureInWindow: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
};

/** A line closing above the one opening: its node and its bar's height. */
export type Closing = { node: Measurable | null; bar: number };

/**
 * Brings a line opened near the bottom out from under the floating dock
 * (`home.lines.reveal-above-the-dock`, D14.4): `reveal(node, tall, above)`
 * scrolls the screen by what the node's top plus its full height runs past
 * the room the dock leaves, plus space.4 (`revealBy`). `above` is a line
 * still closing above it: measured in the same pass, what its panel still
 * shows then is what will leave (none once it has closed, as under reduced
 * motion), so the settled layout is what counts. Under reduced motion the
 * scroll is at once. Off a tab (no dock padding) or off a screen it does
 * nothing.
 */
export function useRevealAboveDock(): (
  node: Measurable | null,
  tall: number,
  above?: Closing | null,
) => void {
  const screen = useContext(ScreenScrollContext);
  const reduced = useReducedMotion();
  return useCallback(
    (node, tall, above = null) => {
      const view = screen?.scroller.current as
        | (Measurable & ScrollViewInstance)
        | null
        | undefined;
      if (!screen || screen.bottomPadding === null || !view || !node) return;
      const scroll =
        (viewTop: number, viewHeight: number, top: number) =>
        (left: number) => {
          const by = revealBy({
            top,
            height: tall,
            viewTop,
            viewHeight,
            clearance: screen.bottomPadding ?? 0,
            above: left,
          });
          if (by > 0)
            view.scrollTo({ y: screen.scrollY.get() + by, animated: !reduced });
        };
      view.measureInWindow((_x, viewTop, _w, viewHeight) => {
        node.measureInWindow((_nx, top) => {
          const then = scroll(viewTop, viewHeight, top);
          if (!above?.node) return then(0);
          above.node.measureInWindow((_ax, _ay, _aw, height) =>
            then(Math.max(0, height - above.bar)),
          );
        });
      });
    },
    [screen, reduced],
  );
}

/**
 * Options that open under their own row (_Plus d’options_) come into view, the
 * row staying in sight (`revealBy`): smoothly, at once when motion is
 * reduced. `row` is the row that opens them; `scroll` takes the height they
 * open to (`Unfold`'s `onOpened`). It scrolls the sheet they are in, else
 * the screen.
 */
export function useScrollToOptions() {
  const sheet = useContext(SheetScrollContext);
  const screen = useContext(ScreenScrollContext);
  const reduced = useReducedMotion();
  const row = useRef<HostInstance | null>(null);
  const scroll = (tall: number) => {
    const view = sheet ? sheet.view.current : screen?.scroller.current;
    if (!view) return;
    view.measureInWindow((_x, viewTop, _w, now) => {
      row.current?.measureInWindow((_rx, top, _rw, height) => {
        const by = revealBy({
          top,
          height: height + tall,
          viewTop,
          viewHeight: sheet ? Math.min(sheet.most, now + tall) : now,
          clearance: 0,
        });
        const from = sheet ? sheet.offset.current : screen?.scrollY.get();
        if (by > 0) view.scrollTo({ y: (from ?? 0) + by, animated: !reduced });
      });
    });
  };
  return { row, scroll };
}
