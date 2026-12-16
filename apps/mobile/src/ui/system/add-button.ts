// The Add button's colors and geometry (pocket-controls § Add button). It is
// a button, so it takes the action color (`primary` / `onPrimary`), never
// `pocket.brand`: in dark the brand blue is darker than the press base and
// would read as a brand surface (D24). Its body is the brand pocket drawn by
// the shared `pocketPath`, with the Surligneur bar above its top edge, tilted
// as on the app icon, as the web FAB draws it.
import { brandPocket, pocketPath } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import type { Theme } from "../theme-map";

export type AddButtonLook = { body: string; content: string; bar: string };

export function addButtonLook(
  theme: Pick<Theme, "colors" | "pocket">,
): AddButtonLook {
  return {
    body: theme.colors.primary,
    content: theme.colors.onPrimary,
    bar: theme.pocket.heroSwipe,
  };
}

/** The bar's tilt, the right end rising (07-iconography § App icon). */
export const ADD_BAR_TILT = -4;

/** While the second action is offered: 4 higher, 3 degrees more askew. */
export const ADD_BAR_RAISED = { up: 4, turn: 3 } as const;

export type AddButtonShape = {
  /** The pocket's path in its `side` × `side` box. */
  body: string;
  /** Room above the pocket for the bar (part of the button's box and target). */
  barRoom: number;
  /** The bar in the room above the pocket: inset 6 % from each side. */
  bar: { top: number; left: number; width: number; height: number };
  /** Where `add` sits, from the top of the button's box (bar room included). */
  icon: { top: number; left: number };
};

/** The extended button's visible label (pocket-controls § Add button). */
export const ADD_BUTTON_EXTENDED_LABEL = "Dépense";

/** It folds after a scroll down of more than 8dp (pocket-controls § Add button § Behaviour). */
export const COLLAPSE_AFTER_DP = 8;

// The collapsed pocket is the brand pocket; the extended one the pocket card
// at 56dp: top corners 16, arc a quarter of the height (pocket-controls §
// Add button § Anatomy).
const COLLAPSED = brandPocket(size.fab);
const EXTENDED = { topRadius: 16, depth: size.fab / 4 };

const LABEL_LEFT = space[4] + size.icon + space[3];

/** Where the label starts: after `add`, which stays where the collapsed pocket centers it. */
export function addButtonLabelLeft(): number {
  return LABEL_LEFT;
}

/**
 * How much of the label shows at `width`: up to the pocket's right edge, so
 * nothing shows past it while the button folds and extends (the label's
 * fade is faster than the width, but not over at every frame).
 */
export function addButtonLabelClip(width: number): number {
  "worklet";
  return Math.max(0, width - LABEL_LEFT);
}

export type AddButtonLabelFrame = {
  /** The box that cuts the label at the pocket's right edge (its width follows the fold). */
  clip: { top: number; left: number; height: number };
  /** The row inside it the label centers in: centered on `add`'s line. */
  room: { top: number; height: number };
};

/**
 * Where the extended label is laid out and cut: the clip box is the button's
 * full height (bar room included), so it cuts the label only at the right;
 * the label centers in a row as tall as the pocket (56dp), centered on
 * `add`'s line, so a 200% font scale (a 40dp line) fits whole
 * (10-accessibility). A row as tall as `add` (24dp) would cap the text's
 * height and cut it at the bottom.
 */
export function addButtonLabelFrame(): AddButtonLabelFrame {
  const shape = addButtonShape(size.fab);
  return {
    clip: { top: 0, left: LABEL_LEFT, height: size.fab + shape.barRoom },
    // The pocket's height, centred on add's line.
    room: {
      top: shape.icon.top + size.icon / 2 - size.fab / 2,
      height: size.fab,
    },
  };
}

/** The extended width for a label `labelWidth` wide: `space.4`, add, `space.3`, label, `space.4`. */
export function addButtonExtendedWidth(labelWidth: number): number {
  return Math.max(size.fab, addButtonLabelLeft() + labelWidth + space[4]);
}

function r3(v: number): number {
  "worklet";
  return Math.round(v * 1000) / 1000;
}

/**
 * The pocket at `width`, `progress` from collapsed (0) to extended (1): the
 * shared `pocketPath`, redrawn at each width with the top corners and the
 * arc between the brand pocket's and the pocket card's. A worklet copy of
 * `pocketPath` (the test holds it to the shared one), so the UI thread can
 * draw every frame of the fold.
 */
export function addButtonPocket(width: number, progress: number): string {
  "worklet";
  const h = size.fab;
  const r =
    COLLAPSED.topRadius + (EXTENDED.topRadius - COLLAPSED.topRadius) * progress;
  const want = COLLAPSED.depth + (EXTENDED.depth - COLLAPSED.depth) * progress;
  const depth = Math.min(want, h - r);
  const rx = width / 2;
  const side = h - depth;
  return [
    `M${r3(r)} 0`,
    `L${r3(width - r)} 0`,
    `A${r3(r)} ${r3(r)} 0 0 1 ${r3(width)} ${r3(r)}`,
    `L${r3(width)} ${r3(side)}`,
    `A${r3(rx)} ${r3(depth)} 0 0 1 ${r3(rx)} ${r3(h)}`,
    `A${r3(rx)} ${r3(depth)} 0 0 1 0 ${r3(side)}`,
    `L0 ${r3(r)}`,
    `A${r3(r)} ${r3(r)} 0 0 1 ${r3(r)} 0Z`,
  ].join("");
}

/** The bar at `width`: inset 6 % from each side, as on the collapsed pocket. */
export function addButtonBar(width: number): { left: number; width: number } {
  "worklet";
  const inset = Math.round(width * 0.06);
  return { left: inset, width: width - 2 * inset };
}

export type ScrollFold = {
  collapsed: boolean;
  lastY: number;
  /** Where the current scroll down started. */
  anchorY: number;
};

/**
 * The fold once the list scrolled to `y`: folded after more than 8dp down
 * from where the scroll down started; extended on any scroll up and at the
 * top (the pull-to-refresh overscroll included).
 */
export function scrollFold(state: ScrollFold, y: number): ScrollFold {
  if (y <= 0) return { collapsed: false, lastY: y, anchorY: 0 };
  if (y < state.lastY) return { collapsed: false, lastY: y, anchorY: y };
  return {
    collapsed: state.collapsed || y - state.anchorY > COLLAPSE_AFTER_DP,
    lastY: y,
    anchorY: state.anchorY,
  };
}

export function addButtonShape(side: number): AddButtonShape {
  const barRoom = space[3];
  const height = space[2];
  const inset = Math.round(side * 0.06);
  return {
    body: pocketPath({ width: side, height: side, ...brandPocket(side) }),
    barRoom,
    // A 2dp seam between the bar and the pocket's top edge.
    bar: {
      top: barRoom - height - space.half,
      left: inset,
      width: side - 2 * inset,
      height,
    },
    // Centred on the pocket's centre of area, so it sits above the arc
    // (pocket-controls § Add button), not in the box's middle, 12dp into it.
    icon: {
      top: barRoom + Math.round(pocketCentre(side) - size.icon / 2),
      left: (side - size.icon) / 2,
    },
  };
}

/**
 * The brand pocket's centre of area, from its top edge: the straight-sided
 * part and the half-ellipse under it, weighed by their areas (the top
 * corners' rounding is left out: under a tenth of a dp).
 */
function pocketCentre(side: number): number {
  const { depth } = brandPocket(side);
  const top = side - depth;
  const rect = side * top;
  const half = (Math.PI * (side / 2) * depth) / 2;
  const arcCentre = top + (4 * depth) / (3 * Math.PI);
  return (rect * (top / 2) + half * arcCentre) / (rect + half);
}
