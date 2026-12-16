// The top bar's scroll state (system-components § The quiet header,
// everywhere; navigation.header.keep-the-page-colour): the bar keeps the
// page's colour, and as soon as content is under it a short fade shows just
// below, on `spring.effects.default`. Top-level titles have no
// highlighter swipe any more (B5): the tabs draw their own header
// (`ui/bars`), the pushed screens keep the Compose small bar.
import { motion, size } from "@pocket/tokens";
import type { Theme } from "../theme-map";

/** The fade under the bar (system-components § Top app bars, Tokens). */
export const BAR_SPRING = motion.expressive.effectsDefault;

export type BarState = { scrolled: boolean };

/** Where the bar stands for a scroll offset. Overscroll above the top counts as rest. */
export function barState(scrollY: number): BarState {
  "worklet";
  return { scrolled: scrollY > 0 };
}

export type HeaderEdge = {
  kind: "fade" | "line";
  height: number;
  color: string;
};

/**
 * What shows under the bar once content is there: a fade from the page's
 * colour to clear, or in high contrast an `outline` line.
 */
export function headerEdge(theme: Theme): HeaderEdge {
  return theme.highContrast
    ? { kind: "line", height: size.hairline, color: theme.colors.outline }
    : { kind: "fade", height: size.headerFade, color: theme.colors.surface };
}

/**
 * Whether a screen's scroll view shows its scroll bar. Android awakens the
 * bar whenever the view comes into sight, so a tab flashed it on every
 * visit before anything moved. It shows once the person drags, and hides
 * again when the screen loses focus.
 */
export function scrollIndicatorShown(s: {
  focused: boolean;
  dragged: boolean;
}): boolean {
  return s.focused && s.dragged;
}
