// The screen's scroll, shared with what it holds (Screen.tsx provides it):
// its offset, the dock's padding, the scroll view and the pinned bar. Kept
// apart from Screen.tsx so what reads it (and its tests) need not pull in
// the screen's native top bar.
import { createContext, useCallback, useContext } from "react";
import type { ScrollViewInstance } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { revealBy } from "./reveal";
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

/** What `useRevealAboveDock` measures: a host view's window place. */
export type Measurable = {
  measureInWindow: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
};

/**
 * Brings a line opened near the bottom out from under the floating dock
 * (`home.lines.reveal-above-the-dock`, D14.4): `reveal(node, tall, above)`
 * scrolls the screen by what the node's top plus its full height runs past
 * the room the dock leaves, plus space.4 (`revealBy`); `above` is a panel
 * still closing above it. Under reduced motion the scroll is at once. Off a
 * tab (no dock padding) or off a screen it does nothing.
 */
export function useRevealAboveDock(): (
  node: Measurable | null,
  tall: number,
  above?: number,
) => void {
  const screen = useContext(ScreenScrollContext);
  const reduced = useReducedMotion();
  return useCallback(
    (node, tall, above = 0) => {
      const view = screen?.scroller.current as
        | (Measurable & ScrollViewInstance)
        | null
        | undefined;
      if (!screen || screen.bottomPadding === null || !view || !node) return;
      view.measureInWindow((_x, viewTop, _w, viewHeight) => {
        node.measureInWindow((_nx, top) => {
          const by = revealBy({
            top,
            height: tall,
            viewTop,
            viewHeight,
            clearance: screen.bottomPadding ?? 0,
            above,
          });
          if (by > 0)
            view.scrollTo({ y: screen.scrollY.get() + by, animated: !reduced });
        });
      });
    },
    [screen, reduced],
  );
}
