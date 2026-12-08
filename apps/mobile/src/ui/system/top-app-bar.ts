// The top-level tabs' medium flexible bar, as the interim system-components
// Decision 1 allows: a small TopAppBar over a scroll view whose first row is
// the page title in headlineMedium (with the swipe). The bar's own title fades
// in once that row has scrolled under it, and the container turns
// surfaceContainer as soon as anything scrolls under it.
import { motion, size, space, type } from "@pocket/tokens";
import type { Theme } from "../theme-map";

/** The expanded part of the bar: 112dp − 64dp, title on its baseline row. */
export const LARGE_TITLE_ROW = {
  minHeight: size.topAppBarMediumFlexible - size.topAppBarSmall,
  paddingHorizontal: space[4],
  paddingBottom:
    size.topAppBarMediumFlexible -
    size.topAppBarSmall -
    type.headlineMedium.lineHeight,
} as const;

/** Bar colour and title fade (system-components § Top app bars, Tokens). */
export const BAR_SPRING = motion.expressive.effectsDefault;

export type BarState = { scrolled: boolean; showTitle: boolean };

/**
 * Where the bar stands for a scroll offset, given the large title row's
 * measured height. Overscroll above the top counts as rest.
 */
export function barState(scrollY: number, titleHeight: number): BarState {
  "worklet";
  return {
    scrolled: scrollY > 0,
    showTitle: scrollY > 0 && scrollY >= titleHeight,
  };
}

export function barColors(theme: Theme): { rest: string; scrolled: string } {
  return {
    rest: theme.colors.surface,
    scrolled: theme.colors.surfaceContainer,
  };
}
