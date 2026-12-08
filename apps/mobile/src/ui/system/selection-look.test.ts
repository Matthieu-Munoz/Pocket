import { colors, motion, pocket } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor, withOpacity } from "../theme-map";
import type { SegmentOptions } from "./SegmentedButtons";
import {
  checkLook,
  chipLook,
  segmentLook,
  switchHaptic,
  switchLook,
  switchThumb,
} from "./selection-look";

const light = themeFor("light");
const faded = withOpacity(
  colors.light.onSurface,
  motion.stateLayer.disabledContent,
);
const fadedLine = withOpacity(
  colors.light.onSurface,
  motion.stateLayer.disabledContainer,
);

describe("chipLook", () => {
  it("rests white with a 1.5dp outlineVariant border", () => {
    expect(chipLook(false, false, light)).toEqual({
      fill: pocket.light.field,
      border: colors.light.outlineVariant,
      content: colors.light.onSurfaceVariant,
    });
  });

  it("selects on primaryContainer (a selection, not a brand surface)", () => {
    expect(chipLook(true, false, light)).toEqual({
      fill: colors.light.primaryContainer,
      border: null,
      content: colors.light.onPrimaryContainer,
    });
  });

  it("fades when disabled", () => {
    expect(chipLook(true, true, light)).toEqual({
      fill: null,
      border: fadedLine,
      content: faded,
    });
  });
});

describe("segmentLook", () => {
  it("keeps the shared outline on the selected segment", () => {
    expect(segmentLook(true, false, light)).toEqual({
      fill: colors.light.primaryContainer,
      border: colors.light.outlineVariant,
      content: colors.light.onPrimaryContainer,
    });
    expect(segmentLook(false, false, light)).toEqual({
      fill: pocket.light.field,
      border: colors.light.outlineVariant,
      content: colors.light.onSurface,
    });
  });
});

describe("checkLook (checkbox and radio)", () => {
  it("fills Encre with a white mark when checked", () => {
    expect(checkLook(true, false, light)).toEqual({
      mark: colors.light.primary,
      onMark: colors.light.onPrimary,
    });
  });

  it("outlines in onSurfaceVariant when not", () => {
    expect(checkLook(false, false, light).mark).toBe(
      colors.light.onSurfaceVariant,
    );
  });

  it("fades when disabled", () => {
    expect(checkLook(true, true, light)).toEqual({
      mark: faded,
      onMark: colors.light.surface,
    });
  });
});

describe("switchLook", () => {
  it("is an Encre track with a white thumb and an Encre check when on", () => {
    expect(switchLook(true, false, light)).toEqual({
      track: colors.light.primary,
      trackBorder: null,
      thumb: colors.light.onPrimary,
      icon: colors.light.primary,
    });
  });

  it("is an outlined track with an outline thumb and no check when off", () => {
    expect(switchLook(false, false, light)).toEqual({
      track: colors.light.surfaceContainerHighest,
      trackBorder: colors.light.outline,
      thumb: colors.light.outline,
      icon: null,
    });
  });

  it("fades the check with the rest when disabled", () => {
    expect(switchLook(true, true, light).icon).toBe(faded);
    expect(switchLook(false, true, light).icon).toBeNull();
  });
});

describe("switchThumb", () => {
  it("is 24dp at the end when on, 16dp at the start when off, 28dp while pressed", () => {
    expect(switchThumb(true, false)).toEqual({ size: 24, left: 24, top: 4 });
    expect(switchThumb(false, false)).toEqual({ size: 16, left: 8, top: 8 });
    expect(switchThumb(true, true)).toEqual({ size: 28, left: 22, top: 2 });
    expect(switchThumb(false, true)).toEqual({ size: 28, left: 2, top: 2 });
  });
});

describe("switchHaptic", () => {
  it("names the toggle haptic by the new state", () => {
    expect(switchHaptic(true)).toBe("toggleOn");
    expect(switchHaptic(false)).toBe("toggleOff");
  });
});

describe("SegmentOptions (pocket-controls § Segmented buttons)", () => {
  it("takes two or three segments, never four (the type refuses it)", () => {
    const two: SegmentOptions<"a" | "b"> = [
      { value: "a", label: "A" },
      { value: "b", label: "B" },
    ];
    const three: SegmentOptions<"a" | "b" | "c"> = [
      { value: "a", label: "A" },
      { value: "b", label: "B" },
      { value: "c", label: "C" },
    ];
    // @ts-expect-error four or more options use radio buttons or a select
    const four: SegmentOptions<"a" | "b" | "c" | "d"> = [
      { value: "a", label: "A" },
      { value: "b", label: "B" },
      { value: "c", label: "C" },
      { value: "d", label: "D" },
    ];
    expect([two.length, three.length, four.length]).toEqual([2, 3, 4]);
  });
});
