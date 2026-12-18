// The screen's scroll, shared with what it holds (Screen.tsx provides it):
// its offset, the dock's padding, the scroll view and the pinned bar. Kept
// apart from Screen.tsx so what reads it (and its tests) need not pull in
// the screen's native top bar.
import { createContext } from "react";
import type { ScrollViewInstance } from "react-native";
import type { SharedValue } from "react-native-reanimated";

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
