import { brandPocket, pocketPath } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor } from "../theme-map";
import { addButtonLook, addButtonShape } from "./add-button";
import { addContact } from "./press";

describe("addButtonLook (pocket-controls § Add button)", () => {
  it("keeps the brand fill and its white glyph in both schemes (D16.5, FH-02, FC-06)", () => {
    for (const scheme of ["light", "dark"] as const) {
      const theme = themeFor(scheme);
      expect(addButtonLook(theme)).toEqual({
        body: theme.pocket.brand,
        content: theme.pocket.onBrand,
        bar: theme.pocket.heroSwipe,
      });
    }
    // The Home lock's dark dock: the saturated blue, not the pale primary.
    const dark = themeFor("dark");
    expect(addButtonLook(dark).body).not.toBe(dark.colors.primary);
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

  // pocket-controls § Add button: "content sits above the arc" (ds-repass
  // follow-up, Phase 7 MK2). The brand pocket is half arc (its depth is half
  // its side), so add centred in the 56dp box sat 12dp into it. It centres
  // on the pocket's own centre of area instead: the straight-sided top and
  // the half-ellipse under it, weighed by their areas.
  it("centres add on the pocket's centre of area, higher than the box's middle", () => {
    const icon = shape.icon;
    expect(icon.left).toBe((56 - size.icon) / 2);
    const { depth } = brandPocket(56);
    const top = 56 - depth;
    const rect = 56 * top;
    const half = (Math.PI * 28 * depth) / 2;
    const centre =
      (rect * (top / 2) + half * (top + (4 * depth) / (3 * Math.PI))) /
      (rect + half);
    const middle = icon.top - shape.barRoom + size.icon / 2;
    expect(Math.abs(middle - centre)).toBeLessThanOrEqual(0.5);
    expect(middle).toBeLessThan(28);
    expect(Number.isInteger(icon.top)).toBe(true);
    // Its bottom corners stay well inside the arc.
    const bottom = icon.top - shape.barRoom + size.icon;
    const dy = bottom - top;
    const halfWidth = 28 * Math.sqrt(1 - (dy / depth) ** 2);
    expect(28 - halfWidth + space[2]).toBeLessThan(icon.left);
  });
});

it("ties lip and plus to the face and stops them on release or reduced motion", () => {
  expect(addContact(0, false)).toEqual({ lift: 0, turn: 0 });
  expect(addContact(size.pressDepth, false)).toEqual({
    lift: -size.pressDepth,
    turn: 12,
  });
  expect(addContact(size.pressDepth / 2, false).turn).toBe(6);
  expect(addContact(size.pressDepth, true)).toEqual({ lift: 0, turn: 0 });
});
