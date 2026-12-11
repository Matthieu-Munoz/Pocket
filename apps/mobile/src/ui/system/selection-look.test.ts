import { NARROW_NBSP } from "@pocket/shared";
import { colors, motion, pocket, size } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor, withOpacity } from "../theme-map";
import type { SegmentOptions } from "./SegmentedButtons";
import {
  checkLook,
  checkMark,
  checkMarkFrame,
  chipLabel,
  chipLeading,
  chipLook,
  chipRemoveLabel,
  choiceCardLook,
  SWITCH_TRACK_HEIGHT,
  segmentFocusRing,
  segmentLook,
  switchHaptic,
  switchIcon,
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

  it("is tonal in dark mode, so the selected segment isn't the loudest thing on Plan (audit P13)", () => {
    const dark = themeFor("dark");
    expect(segmentLook(true, false, dark)).toEqual({
      fill: colors.dark.secondaryContainer,
      border: colors.dark.outlineVariant,
      content: colors.dark.onSecondaryContainer,
    });
    expect(segmentFocusRing(true, dark)).toBe(colors.dark.onSecondaryContainer);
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

describe("choiceCardLook (pocket-components § Leftover choice, Tokens)", () => {
  const dark = themeFor("dark");

  it("rests on pocket.object with a 1dp outlineVariant border", () => {
    expect(choiceCardLook(false, false, light)).toEqual({
      fill: pocket.light.object,
      border: colors.light.outlineVariant,
      content: colors.light.onSurface,
      muted: colors.light.onSurfaceVariant,
    });
    expect(choiceCardLook(false, false, dark).fill).toBe(pocket.dark.object);
  });

  it("selected: secondaryContainer, onSecondaryContainer text, no border; the dark palette in dark mode", () => {
    expect(choiceCardLook(true, false, light)).toEqual({
      fill: colors.light.secondaryContainer,
      border: null,
      content: colors.light.onSecondaryContainer,
      muted: colors.light.onSecondaryContainer,
    });
    expect(choiceCardLook(true, false, dark).fill).toBe(
      colors.dark.secondaryContainer,
    );
  });

  it("disabled: the faded content and line", () => {
    expect(choiceCardLook(false, true, light)).toEqual({
      fill: pocket.light.object,
      border: fadedLine,
      content: faded,
      muted: faded,
    });
  });
});

describe("checkLook in error (pocket-controls § Checkbox, Tokens)", () => {
  it("borders the box in error, and fills it in error when checked", () => {
    expect(checkLook(false, false, light, true).mark).toBe(colors.light.error);
    expect(checkLook(true, false, light, true)).toEqual({
      mark: colors.light.error,
      onMark: colors.light.onError,
    });
  });
});

describe("checkMark (the checkbox's check, drawn in)", () => {
  it("runs from (0.2, 0.5) to (0.4, 0.7) to (0.8, 0.3) of the box, as on web", () => {
    const mark = checkMark(18);
    expect(mark.d).toBe("M3.6 9L7.2 12.6L14.4 5.4");
    expect(mark.length).toBeCloseTo(10.8 * Math.SQRT2, 6);
  });

  it("is hidden at progress 0 and fully drawn at 1; reduced motion only fades it", () => {
    const { length } = checkMark(18);
    expect(checkMarkFrame(length, 0, false)).toEqual({
      strokeDashoffset: length,
      opacity: 0,
    });
    expect(checkMarkFrame(length, 1, false)).toEqual({
      strokeDashoffset: 0,
      opacity: 1,
    });
    expect(checkMarkFrame(length, 0.5, false).strokeDashoffset).toBeCloseTo(
      length / 2,
    );
    expect(checkMarkFrame(length, 0.5, true)).toEqual({
      strokeDashoffset: 0,
      opacity: 0.5,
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

describe("switchIcon (the check cross-fades, 06-motion § Switch)", () => {
  it("shows the look's check at full opacity when on", () => {
    expect(switchIcon(switchLook(true, false, light), "#000000")).toEqual({
      tint: colors.light.primary,
      opacity: 1,
    });
  });

  it("fades out to 0 when off, keeping the last tint while it fades", () => {
    expect(
      switchIcon(switchLook(false, false, light), colors.light.primary),
    ).toEqual({ tint: colors.light.primary, opacity: 0 });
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

describe("chipLabel (one line, ellipsis after 24 characters)", () => {
  it("keeps a label of 24 characters or fewer", () => {
    expect(chipLabel("Ligne : Courses")).toBe("Ligne : Courses");
    expect(chipLabel("a".repeat(24))).toBe("a".repeat(24));
  });

  it("cuts a longer one after 24 characters with …, no space before it", () => {
    expect(chipLabel("Assurance habitation et auto")).toBe(
      "Assurance habitation et…",
    );
    expect(chipLabel("Abonnements de streaming vidéo")).toBe(
      "Abonnements de streaming…",
    );
  });
});

describe("chipRemoveLabel (09-content: Retirer « courses bio »)", () => {
  it("names the close button after the chip, narrow no-break spaces inside the guillemets", () => {
    expect(chipRemoveLabel("courses bio")).toBe(
      `Retirer «${NARROW_NBSP}courses bio${NARROW_NBSP}»`,
    );
  });
});

describe("chipLeading (pocket-controls § Chips, Selected)", () => {
  it("swaps an icon for the check when selected", () => {
    expect(chipLeading("icon", true)).toBe("check");
    expect(chipLeading("icon", false)).toBe("leading");
  });

  it("keeps a line chip's avatar when selected (its icon becomes the check)", () => {
    expect(chipLeading("avatar", true)).toBe("leading");
  });

  it("shows the check alone on a selected chip with nothing before its label", () => {
    expect(chipLeading("none", true)).toBe("check");
    expect(chipLeading("none", false)).toBe("none");
  });
});

describe("segmentFocusRing (R18: inset ring, the fill's content color when selected)", () => {
  it("is primary on an unselected segment", () => {
    expect(segmentFocusRing(false, light)).toBe(colors.light.primary);
  });

  it("is onPrimaryContainer on the selected primaryContainer fill, in every scheme", () => {
    for (const scheme of [
      "light",
      "highContrastLight",
      "highContrastDark",
    ] as const) {
      const theme = themeFor(scheme);
      expect(segmentFocusRing(true, theme)).toBe(
        theme.colors.onPrimaryContainer,
      );
    }
  });
});

describe("switch track (pocket-controls § Switch, Anatomy)", () => {
  it("is size.switchTrackHeight tall", () => {
    expect(SWITCH_TRACK_HEIGHT).toBe(size.switchTrackHeight);
  });
});
