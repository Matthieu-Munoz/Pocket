import { brandPocket, pocketPath } from "@pocket/shared";
import { size, space, type as typeScale } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor } from "../theme-map";
import {
  ADD_BUTTON_EXTENDED_LABEL,
  addButtonBar,
  addButtonExtendedWidth,
  addButtonLabelClip,
  addButtonLabelFrame,
  addButtonLabelLeft,
  addButtonLook,
  addButtonPocket,
  addButtonShape,
  scrollFold,
} from "./add-button";
import { addContact } from "./press";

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

// The extended Add button (pocket-controls § Add button, home.md § Android
// layout): the wide pocket with `add` and _Dépense_, folding to the 56dp brand
// pocket after a scroll down of more than 8dp, back on any scroll up and at
// the top.
describe("the extended Add button", () => {
  it("is labelled Dépense: add 24dp then the label, space.4 padding, space.3 between", () => {
    expect(ADD_BUTTON_EXTENDED_LABEL).toBe("Dépense");
    expect(addButtonExtendedWidth(60)).toBe(
      space[4] + size.icon + space[3] + 60 + space[4],
    );
    // Never narrower than the collapsed pocket.
    expect(addButtonExtendedWidth(0)).toBeGreaterThanOrEqual(size.fab);
  });

  it("keeps add where the collapsed pocket has it, so only the label fades", () => {
    expect(space[4]).toBe(addButtonShape(size.fab).icon.left);
    expect(addButtonLabelLeft()).toBe(space[4] + size.icon + space[3]);
  });

  it("draws the 56dp brand pocket collapsed", () => {
    expect(addButtonPocket(56, 0)).toBe(
      pocketPath({ width: 56, height: 56, ...brandPocket(56) }),
    );
  });

  it("draws the pocket card extended: top corners 16, arc a quarter of the height", () => {
    expect(addButtonPocket(132, 1)).toBe(
      pocketPath({ width: 132, height: 56, topRadius: 16, depth: 14 }),
    );
  });

  it("redraws the pocket from pocketPath at each width in between", () => {
    const { topRadius, depth } = brandPocket(56);
    expect(addButtonPocket(94, 0.5)).toBe(
      pocketPath({
        width: 94,
        height: 56,
        topRadius: (topRadius + 16) / 2,
        depth: (depth + 14) / 2,
      }),
    );
  });

  it("spans the bar 6 % in from each side at any width", () => {
    expect(addButtonBar(56)).toEqual({
      left: addButtonShape(56).bar.left,
      width: addButtonShape(56).bar.width,
    });
    expect(addButtonBar(132)).toEqual({ left: 8, width: 116 });
  });
});

describe("addButtonLabelClip (the label stays inside the pocket)", () => {
  const left = addButtonLabelLeft();

  it("ends the label's room at the pocket's right edge at every width", () => {
    for (const width of [56, 70, 90, 110, 132]) {
      expect(left + addButtonLabelClip(width)).toBe(width);
    }
  });

  it("leaves the whole label showing once extended, and past it in the overshoot", () => {
    const label = 63;
    const full = addButtonExtendedWidth(label);
    expect(addButtonLabelClip(full)).toBeGreaterThanOrEqual(label);
    expect(addButtonLabelClip(full + 6)).toBeGreaterThan(
      addButtonLabelClip(full),
    );
  });

  it("is never negative (the spring undershoots the 56dp pocket)", () => {
    expect(addButtonLabelClip(40)).toBe(0);
  });
});

describe("addButtonLabelFrame (the label is cut only at the right)", () => {
  const shape = addButtonShape(size.fab);
  const { clip, room } = addButtonLabelFrame();
  const buttonHeight = size.fab + shape.barRoom;

  it("centers the label on add's line", () => {
    const addMiddle = shape.icon.top + size.icon / 2;
    expect(clip.top + room.top + room.height / 2).toBe(addMiddle);
    expect(clip.left).toBe(addButtonLabelLeft());
  });

  it("keeps the label whole top and bottom at a 200% font scale (10-accessibility)", () => {
    // labelLarge at 200% is a 40dp line, taller than add's 24dp row. The
    // room caps the text's height (Yoga measures it at most as tall as its
    // row, and the TextView clips to its bounds), and the clip box cuts
    // whatever leaves it: the line must fit in both.
    for (const scale of [1, 1.3, 2]) {
      const line = typeScale.labelLarge.lineHeight * scale;
      expect(line).toBeLessThanOrEqual(room.height);
    }
    expect(room.top).toBeGreaterThanOrEqual(0);
    expect(room.top + room.height).toBeLessThanOrEqual(clip.height);
  });

  it("stays inside the button's box (bar room included)", () => {
    expect(clip.top).toBeGreaterThanOrEqual(0);
    expect(clip.top + clip.height).toBeLessThanOrEqual(buttonHeight);
  });
});

describe("scrollFold (collapse on scroll)", () => {
  const start = { collapsed: false, lastY: 0, anchorY: 0 };

  it("stays extended for a scroll down of 8dp, collapses past it", () => {
    expect(scrollFold(start, 8).collapsed).toBe(false);
    expect(scrollFold(scrollFold(start, 8), 9).collapsed).toBe(true);
  });

  it("measures the 8dp from where the scroll down started", () => {
    const up = scrollFold({ collapsed: true, lastY: 300, anchorY: 0 }, 200);
    expect(up.collapsed).toBe(false);
    expect(scrollFold(up, 206).collapsed).toBe(false);
    expect(scrollFold(scrollFold(up, 206), 209).collapsed).toBe(true);
  });

  it("extends on any scroll up and at the top", () => {
    const down = scrollFold(start, 120);
    expect(down.collapsed).toBe(true);
    expect(scrollFold(down, 119).collapsed).toBe(false);
    expect(scrollFold(down, 0).collapsed).toBe(false);
    // The pull-to-refresh overscroll counts as the top.
    expect(scrollFold(down, -4).collapsed).toBe(false);
  });

  it("stays folded while the scroll keeps going down", () => {
    let s = scrollFold(start, 40);
    for (const y of [60, 200, 600]) s = scrollFold(s, y);
    expect(s.collapsed).toBe(true);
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
