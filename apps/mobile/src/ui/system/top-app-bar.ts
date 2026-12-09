// The top bar's scroll state (system-components § Top app bars; bars spec
// § Header): the container turns surfaceContainer as soon as content
// scrolls under it, on `spring.effects.default`. Top-level titles have no
// highlighter swipe any more (B5): the tabs draw their own header
// (`ui/bars`), the pushed screens keep the Compose small bar.
import { motion } from "@pocket/tokens";
import type { Theme } from "../theme-map";

/** Bar colour (system-components § Top app bars, Tokens). */
export const BAR_SPRING = motion.expressive.effectsDefault;

export type BarState = { scrolled: boolean };

/** Where the bar stands for a scroll offset. Overscroll above the top counts as rest. */
export function barState(scrollY: number): BarState {
  "worklet";
  return { scrolled: scrollY > 0 };
}

export function barColors(theme: Theme): { rest: string; scrolled: string } {
  return {
    rest: theme.colors.surface,
    scrolled: theme.colors.surfaceContainer,
  };
}
