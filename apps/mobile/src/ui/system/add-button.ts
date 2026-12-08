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
export const ADD_BAR_TILT = "-4deg";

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
    // Centered in the pocket: above the arc's corners at every size.
    icon: {
      top: barRoom + (side - size.icon) / 2,
      left: (side - size.icon) / 2,
    },
  };
}
