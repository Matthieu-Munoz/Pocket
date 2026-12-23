// The Add button's colors and geometry (pocket-controls § Add button). It
// keeps the brand fill and its white glyph in dark too, as the Home lock's
// dark dock draws it (D16.5, which replaces D24's pale `primary`). Its body is the brand pocket drawn by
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
    body: theme.pocket.brand,
    content: theme.pocket.onBrand,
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
