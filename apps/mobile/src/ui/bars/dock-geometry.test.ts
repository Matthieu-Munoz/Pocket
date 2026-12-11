import { size, space } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor, withOpacity } from "../theme-map";
import {
  accessoryBottom,
  addBottom,
  chromeHeight,
  contentBottomPadding,
  DOCK_LABEL_SCALE_CAP,
  DOCK_TABS,
  dockGeometry,
  dockLabelScale,
  dockLook,
  iconStart,
  MIN_SLOT,
  PILL_INSET,
  PILL_MIDDLE,
  pillFrame,
  pillPadding,
  pillParts,
  reselectAction,
  tabFrames,
} from "./dock-geometry";

/**
 * The labels' widths at font scale 1 in `labelMedium` SemiBold (12sp),
 * rounded up: the longest is _Comptes_.
 */
const LABEL_AT_1 = { Accueil: 44, Activité: 47, Plan: 25, Comptes: 50 };
type Label = keyof typeof LABEL_AT_1;
const LABELS = Object.keys(LABEL_AT_1) as Label[];
const labelAt = (label: Label, fontScale: number) =>
  Math.ceil(LABEL_AT_1[label] * dockLabelScale(fontScale));

describe("the dock's tabs (bars spec § Dock)", () => {
  it("are Accueil, Activité, Plan and Comptes, in that order", () => {
    expect(DOCK_TABS.map((t) => t.label)).toEqual([
      "Accueil",
      "Activité",
      "Plan",
      "Comptes",
    ]);
    expect(DOCK_TABS.map((t) => t.name)).toEqual([
      "index",
      "activity",
      "plan",
      "accounts",
    ]);
  });
});

describe("the label's font scale", () => {
  it("follows the system up to 1.15, then stops", () => {
    expect(DOCK_LABEL_SCALE_CAP).toBe(1.15);
    expect(dockLabelScale(1)).toBe(1);
    expect(dockLabelScale(1.1)).toBe(1.1);
    expect(dockLabelScale(1.3)).toBe(1.15);
    expect(dockLabelScale(2)).toBe(1.15);
  });

  it("pads the pill 12 / 16 with a 6dp gap, 10 / 12 and 4dp above 1.15", () => {
    expect(pillPadding(1)).toEqual({ start: 12, end: 16, gap: space["1half"] });
    expect(pillPadding(1.15)).toEqual({ start: 12, end: 16, gap: 6 });
    expect(pillPadding(1.3)).toEqual({ start: 10, end: 12, gap: space[1] });
    expect(pillPadding(2)).toEqual({ start: 10, end: 12, gap: 4 });
  });
});

describe("dockGeometry", () => {
  it("is 264dp wide at 360dp: the screen less 2 × 16, Add's 56 and the 8dp gap", () => {
    const g = dockGeometry({ screenWidth: 360, labelWidth: 44, fontScale: 1 });
    expect(g.dockWidth).toBe(264);
    expect(g.inner).toBe(256);
  });

  it("gives the pill its icon, gap, label and padding, the others the rest equally", () => {
    const g = dockGeometry({ screenWidth: 360, labelWidth: 44, fontScale: 1 });
    expect(g.pill).toBe(12 + size.icon + 6 + 44 + 16);
    expect(g.other).toBeCloseTo((256 - g.pill) / 3);
    expect(g.labelMax).toBe(44);
  });

  for (const screenWidth of [360, 411])
    for (const fontScale of [1, 1.3, 2])
      for (const label of LABELS)
        for (const end of [false, true])
          it(`keeps every target at 48dp: ${screenWidth}dp, ×${fontScale}, ${label}${end ? ", end tab" : ""}`, () => {
            const g = dockGeometry({
              screenWidth,
              labelWidth: labelAt(label, fontScale),
              fontScale,
              end,
            });
            // An icon tab is 44dp at the least, and its hit slop makes 48.
            expect(g.other).toBeGreaterThanOrEqual(MIN_SLOT);
            expect(g.other + 2 * g.hitSlop).toBeGreaterThanOrEqual(
              size.touchTarget,
            );
            expect(g.pill).toBeGreaterThanOrEqual(size.touchTarget);
            // The label is never cut at these widths.
            expect(g.labelMax).toBe(labelAt(label, fontScale));
            expect(g.slot + 3 * g.other).toBeCloseTo(g.inner);
          });

  it("keeps icon tabs at 48dp with no hit slop wherever the width allows", () => {
    for (const label of LABELS) {
      const g = dockGeometry({
        screenWidth: 411,
        labelWidth: labelAt(label, 1),
        fontScale: 1,
        end: true,
      });
      expect(g.other).toBeGreaterThanOrEqual(size.touchTarget);
      expect(g.hitSlop).toBe(0);
    }
  });

  it("insets a selected end tab's pill 12dp from the dock's edge, as from its top and bottom", () => {
    expect(PILL_INSET).toBe((size.dock - size.dockIndicator) / 2);
    expect(PILL_INSET).toBe(12);
    const g = dockGeometry({
      screenWidth: 360,
      labelWidth: 44,
      fontScale: 1,
      end: true,
    });
    expect(g.slot).toBe(g.pill + PILL_INSET - space[1]);
    const frames = tabFrames(g, 0, 4);
    const first = pillFrame(g, frames[0] ?? { x: 0, width: 0 }, 0);
    expect(first.x).toBe(PILL_INSET);
    const last = tabFrames(g, 3, 4)[3] ?? { x: 0, width: 0 };
    const lastPill = pillFrame(g, last, 3);
    expect(g.dockWidth - (lastPill.x + lastPill.width)).toBe(PILL_INSET);
    // In the middle, no inset: the pill fills its slot.
    const mid = dockGeometry({
      screenWidth: 360,
      labelWidth: 44,
      fontScale: 1,
    });
    expect(mid.slot).toBe(mid.pill);
    expect(mid.endInset).toBe(0);
  });

  // The spec's 48 to 57 is at the normal padding; the tighter one above
  // 1.15 gives _Plan_'s neighbours 59dp.
  it("stays in the spec's ranges at 360dp: the pill up to 118, the others 44 to 59", () => {
    for (const fontScale of [1, 1.3, 2])
      for (const label of LABELS) {
        const g = dockGeometry({
          screenWidth: 360,
          labelWidth: labelAt(label, fontScale),
          fontScale,
        });
        expect(g.pill).toBeLessThanOrEqual(118);
        expect(g.other).toBeLessThanOrEqual(59);
      }
  });

  it("first tries the tighter padding when the normal one leaves a target under 48dp", () => {
    // 256dp inner at 360dp: 12 + 24 + 6 + 62 + 16 = 120 leaves 45.3 each.
    const g = dockGeometry({ screenWidth: 360, labelWidth: 62, fontScale: 1 });
    expect(g.padding).toEqual({ start: 10, end: 12, gap: 4 });
    expect(g.other).toBeGreaterThanOrEqual(48);
    expect(g.labelMax).toBe(62);
  });

  it("then shortens a label that can't fit rather than shrink a tab under 44dp", () => {
    const g = dockGeometry({ screenWidth: 320, labelWidth: 90, fontScale: 1 });
    expect(g.other).toBe(MIN_SLOT);
    expect(g.hitSlop).toBe(2);
    expect(g.labelMax).toBeLessThan(90);
    expect(g.slot + 3 * g.other).toBe(g.inner);
  });
});

describe("tabFrames", () => {
  it("lays the tabs from the dock's 4dp start padding, the selected one pill-wide", () => {
    const g = dockGeometry({ screenWidth: 360, labelWidth: 44, fontScale: 1 });
    const frames = tabFrames(g, 1, 4);
    expect(frames[0]).toEqual({ x: space[1], width: g.other });
    expect(frames[1]).toEqual({ x: space[1] + g.other, width: g.pill });
    expect(frames[2]?.x).toBeCloseTo(space[1] + g.other + g.pill);
    const last = frames[3];
    expect((last?.x ?? 0) + (last?.width ?? 0)).toBeCloseTo(space[1] + g.inner);
  });
});

describe("iconStart (the icons move by transform, round 2 item 10)", () => {
  it("centres an icon tab's icon in its frame", () => {
    const g = dockGeometry({ screenWidth: 360, labelWidth: 44, fontScale: 1 });
    const frames = tabFrames(g, 1, 4);
    const f = frames[2] ?? { x: 0, width: 0 };
    expect(iconStart(g, f, 2, 1, 4)).toBeCloseTo(
      f.x + (f.width - size.icon) / 2,
    );
  });

  it("puts the selected tab's icon after the pill's start padding", () => {
    const g = dockGeometry({ screenWidth: 360, labelWidth: 47, fontScale: 1 });
    const frames = tabFrames(g, 1, 4);
    const f = frames[1] ?? { x: 0, width: 0 };
    expect(iconStart(g, f, 1, 1, 4)).toBe(f.x + space[3]);
  });

  it("adds the end inset on the dock's edge side for a selected first tab, not the last", () => {
    for (const [selected, inset] of [
      [0, true],
      [3, false],
    ] as const) {
      const g = dockGeometry({
        screenWidth: 360,
        labelWidth: 44,
        fontScale: 1,
        end: true,
      });
      const f = tabFrames(g, selected, 4)[selected] ?? { x: 0, width: 0 };
      const pill = pillFrame(g, f, selected);
      // The icon sits the start padding inside the pill, wherever it is.
      expect(iconStart(g, f, selected, selected, 4)).toBeCloseTo(
        pill.x + g.padding.start,
      );
      expect(pill.x > f.x).toBe(inset);
    }
  });

  it("leaves the label room to its end padding in the pill", () => {
    const g = dockGeometry({ screenWidth: 360, labelWidth: 50, fontScale: 1 });
    const f = tabFrames(g, 3, 4)[3] ?? { x: 0, width: 0 };
    const pill = pillFrame(g, f, 3);
    const labelEnd =
      iconStart(g, f, 3, 3, 4) + size.icon + g.padding.gap + g.labelMax;
    expect(labelEnd).toBeCloseTo(pill.x + pill.width - g.padding.end);
  });
});

describe("pillParts (the pill drawn by transform only, round 2 item 10)", () => {
  it("puts the two round ends at the pill's start and end", () => {
    const p = pillParts(20, 110);
    expect(p.start).toBe(20);
    expect(p.end).toBe(20 + 110 - size.dockIndicator);
  });

  it("scales the middle to span centre to centre of the ends, so no seam shows", () => {
    const p = pillParts(20, 110);
    const half = (PILL_MIDDLE * p.middleScale) / 2;
    const centre = p.middleX + PILL_MIDDLE / 2;
    expect(centre - half).toBeCloseTo(20 + size.dockIndicator / 2);
    expect(centre + half).toBeCloseTo(20 + 110 - size.dockIndicator / 2);
  });

  it("never scales the middle below zero", () => {
    expect(pillParts(0, 10).middleScale).toBe(0);
  });
});

describe("bottom chrome placement (bars spec § Dock, Add, accessory)", () => {
  const inset = 24;

  it("puts the dock 16dp above the gesture bar and centres Add's face on its centre line", () => {
    const dockCentre = inset + space[4] + size.dock / 2;
    // The button's view: the pocket's 56dp face above the 3dp press base.
    const faceCentre = addBottom(inset) + size.pressDepth + size.fab / 2;
    expect(faceCentre).toBe(dockCentre);
  });

  it("puts the accessory 12dp above the dock's top edge", () => {
    expect(accessoryBottom(inset)).toBe(
      inset + space[4] + size.dock + space[3],
    );
  });

  it("pads the content so its last row clears the dock by 24dp", () => {
    expect(contentBottomPadding(inset, false)).toBe(
      inset + space[4] + size.dock + space[6],
    );
    expect(contentBottomPadding(inset, false)).toBe(128);
  });

  it("adds 12 + 40 while the accessory shows", () => {
    expect(contentBottomPadding(inset, true)).toBe(128 + space[3] + 40);
  });

  it("says how tall the chrome stands above the inset (snackbars go above it)", () => {
    expect(chromeHeight({ accessory: false, hidden: false })).toBe(80);
    expect(chromeHeight({ accessory: true, hidden: false })).toBe(132);
    expect(chromeHeight({ accessory: true, hidden: true })).toBe(0);
  });
});

describe("reselectAction (bars spec § Dock, Reselect)", () => {
  it("scrolls a list that isn't at the top back to it", () => {
    for (const tab of ["index", "activity", "plan", "accounts"] as const)
      expect(reselectAction({ tab, atTop: false, away: true })).toBe(
        "scrollTop",
      );
  });

  it("brings Accueil back to the current month from the top", () => {
    expect(reselectAction({ tab: "index", atTop: true, away: true })).toBe(
      "backToNow",
    );
  });

  it("does nothing more at the top elsewhere, or on the current month", () => {
    expect(reselectAction({ tab: "index", atTop: true, away: false })).toBe(
      "none",
    );
    expect(reselectAction({ tab: "activity", atTop: true, away: true })).toBe(
      "none",
    );
    expect(reselectAction({ tab: "plan", atTop: true, away: true })).toBe(
      "none",
    );
  });
});

describe("dockLook (bars spec § Dock, Container and Elevation)", () => {
  it("is the object colour with an outline hairline at 22 % in light", () => {
    const t = themeFor("light");
    expect(dockLook(t)).toEqual({
      container: t.pocket.object,
      hairline: withOpacity(t.colors.outline, 0.22),
      pill: t.pocket.navIndicator,
      onPill: t.pocket.onNavIndicator,
      icon: t.colors.onSurfaceVariant,
      pressed: withOpacity(t.colors.onSurface, 0.1),
    });
  });

  it("is surfaceContainerHigh with an onSurfaceVariant hairline at 10 % in dark", () => {
    const t = themeFor("dark");
    expect(dockLook(t).container).toBe(t.colors.surfaceContainerHigh);
    expect(dockLook(t).hairline).toBe(
      withOpacity(t.colors.onSurfaceVariant, 0.1),
    );
  });
});
