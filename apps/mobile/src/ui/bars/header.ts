// The top header's states (bars spec § Header), pure: Accueil's row at rest
// and on scroll, its two rows at large text, Activité's and Plan's title
// row collapsing, the month heading's swipe and its mark.
import { addMonths, type MonthKey } from "@pocket/shared";
import { size, space, type TypeRole, type as typeScale } from "@pocket/tokens";

/** Above this font scale Accueil's header takes two rows. */
export const HEADER_LARGE_TEXT = 1.15;

export type HomeHeaderLayout = {
  rows: 1 | 2;
  /** The (first) row's minimum height. */
  height: number;
  /** The month name's type role. */
  name: Extract<TypeRole, "headlineSmall" | "headlineSmallCompact">;
  showRange: boolean;
};

/**
 * Accueil: 66dp with the name in `headlineSmall` and the range under it at
 * rest; 58dp, 21/26, no range once content scrolls under it. Above 1.15 font
 * scale, two rows: name and actions (56dp), then range and capsule.
 */
export function homeHeaderLayout(i: {
  fontScale: number;
  scrolled: boolean;
}): HomeHeaderLayout {
  if (i.fontScale > HEADER_LARGE_TEXT)
    return {
      rows: 2,
      height: size.topAppBarCompact,
      name: i.scrolled ? "headlineSmallCompact" : "headlineSmall",
      showRange: !i.scrolled,
    };
  return i.scrolled
    ? {
        rows: 1,
        height: size.monthHeaderCompact,
        name: "headlineSmallCompact",
        showRange: false,
      }
    : {
        rows: 1,
        height: size.monthHeader,
        name: "headlineSmall",
        showRange: true,
      };
}

/**
 * The name is always drawn in `headlineSmall` and scaled to its role, so the
 * move to 21/26 on scroll eases with the row (spring.effects.default)
 * instead of jumping: 21 ÷ 24 scrolled, 1 at rest.
 */
export function nameScale(
  role: Extract<TypeRole, "headlineSmall" | "headlineSmallCompact">,
): number {
  return typeScale[role].fontSize / typeScale.headlineSmall.fontSize;
}

/** Activité's and Plan's title row collapses past this offset. */
export const TITLE_COLLAPSE_AFTER = space[6];

/**
 * The title row past 24dp of scroll is collapsed; it comes back at the top
 * (`y` ≤ 0). Between the two it keeps its state, so the viewport growing
 * under the collapsed row doesn't bring it back.
 */
export function titleRowCollapsed(y: number, collapsed: boolean): boolean {
  "worklet";
  if (y > TITLE_COLLAPSE_AFTER) return true;
  if (y <= 0) return false;
  return collapsed;
}

/** A horizontal swipe of at least 40dp on the heading steps the month. */
export const SWIPE_MIN = space[10];

/**
 * The step for a swipe of `dx`, `dy`: right (+dx) is the previous month,
 * left the next; 0 under 40dp or when it's more down than across.
 */
export function swipeStep(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dy) >= Math.abs(dx)) return 0;
  return dx > 0 ? -1 : 1;
}

/** The month one `step` away, or null past either end (or no step). */
export function stepMonth(
  month: MonthKey,
  step: -1 | 0 | 1,
  bounds: { first: MonthKey; last: MonthKey },
): MonthKey | null {
  if (step === 0) return null;
  const next = addMonths(month, step);
  return next < bounds.first || next > bounds.last ? null : next;
}

export type MonthMark = "highlight" | "closed" | "pencil" | "none";

/**
 * The name's state mark: the highlighter swipe on the current month, filled
 * `task_alt` after a closed one, pencil for a future one, none for a past
 * month not closed (bars spec § Month states).
 */
export function monthMark(m: {
  isCurrent: boolean;
  isFuture: boolean;
  closed: boolean;
}): MonthMark {
  if (m.closed) return "closed";
  if (m.isCurrent) return "highlight";
  if (m.isFuture) return "pencil";
  return "none";
}
