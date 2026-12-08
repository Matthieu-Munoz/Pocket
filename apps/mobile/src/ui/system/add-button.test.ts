import { brandPocket, pocketPath } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor } from "../theme-map";
import { addButtonLook, addButtonShape } from "./add-button";

describe("addButtonLook (pocket-controls § Add button)", () => {
  it("takes the action color, not pocket.brand: primary body, onPrimary icon", () => {
    for (const scheme of ["light", "dark"] as const) {
      const theme = themeFor(scheme);
      expect(addButtonLook(theme)).toEqual({
        body: theme.colors.primary,
        content: theme.colors.onPrimary,
        bar: theme.pocket.heroSwipe,
      });
    }
  });

  it("is not the brand surface in dark (D24): its body is lighter than pocket.brand", () => {
    const dark = themeFor("dark");
    expect(addButtonLook(dark).body).not.toBe(dark.pocket.brand);
  });
});

describe("addButtonShape (05-shape-elevation § Drawing it)", () => {
  const shape = addButtonShape(size.fab);

  it("draws the body as the 56dp brand pocket from pocketPath", () => {
    expect(shape.body).toBe(
      pocketPath({ width: 56, height: 56, ...brandPocket(56) }),
    );
  });

  it("keeps room above the pocket for the bar, as the web FAB does", () => {
    expect(shape.barRoom).toBe(space[3]);
    expect(shape.bar.height).toBe(space[2]);
    expect(shape.bar.top + shape.bar.height).toBeLessThan(shape.barRoom);
  });

  it("centers add in the pocket, clear of the arc's corners", () => {
    const icon = shape.icon;
    expect(icon.left).toBe((56 - size.icon) / 2);
    expect(icon.top).toBe(shape.barRoom + (56 - size.icon) / 2);
    // The icon's bottom corners sit inside the half-circle arc.
    const { depth } = brandPocket(56);
    const bottom = icon.top - shape.barRoom + size.icon;
    const dy = bottom - (56 - depth);
    const halfWidth = Math.sqrt(28 ** 2 - dy ** 2);
    expect(28 - halfWidth).toBeLessThan(icon.left);
  });
});
