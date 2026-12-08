import { fieldLook } from "@pocket/shared";
import { colors, motion, pocket } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor, withOpacity } from "../theme-map";
import { fieldColors, fieldPadding } from "./field-colors";

const rest = { focused: false, error: false, disabled: false };

describe("fieldColors", () => {
  it("rests white with the field border", () => {
    expect(fieldColors(fieldLook(rest), themeFor("light"))).toEqual({
      fill: pocket.light.field,
      border: pocket.light.fieldBorder,
      borderWidth: 1.5,
      halo: null,
      label: colors.light.onSurface,
      text: colors.light.onSurface,
    });
  });

  it("turns Encre with the focus halo when focused", () => {
    const c = fieldColors(
      fieldLook({ ...rest, focused: true }),
      themeFor("dark"),
    );
    expect(c.border).toBe(colors.dark.primary);
    expect(c.borderWidth).toBe(2);
    expect(c.halo).toBe(pocket.dark.focusHalo);
    expect(c.label).toBe(colors.dark.primary);
  });

  it("keeps the error border, an errorContainer halo and an ink label when focused in error", () => {
    const c = fieldColors(
      fieldLook({ ...rest, focused: true, error: true }),
      themeFor("light"),
    );
    expect(c.border).toBe(colors.light.error);
    expect(c.borderWidth).toBe(2);
    expect(c.halo).toBe(colors.light.errorContainer);
    expect(c.label).toBe(colors.light.onSurface);
  });

  it("drops the halo in high contrast: the 2dp border carries focus", () => {
    const focused = fieldColors(
      fieldLook({ ...rest, focused: true }),
      themeFor("highContrastLight"),
    );
    expect(focused.halo).toBeNull();
    expect(focused.borderWidth).toBe(2);
    expect(
      fieldColors(
        fieldLook({ ...rest, focused: true, error: true }),
        themeFor("highContrastDark"),
      ).halo,
    ).toBeNull();
  });

  it("is a borderless surfaceContainer well with 38 % text when disabled", () => {
    const faded = withOpacity(
      colors.light.onSurface,
      motion.stateLayer.disabledContent,
    );
    expect(
      fieldColors(fieldLook({ ...rest, disabled: true }), themeFor("light")),
    ).toEqual({
      fill: colors.light.surfaceContainer,
      border: null,
      borderWidth: 0,
      halo: null,
      label: faded,
      text: faded,
    });
  });
});

describe("fieldPadding", () => {
  it("keeps the text still when the border thickens", () => {
    expect(fieldPadding(1.5) + 1.5).toBe(fieldPadding(2) + 2);
    expect(fieldPadding(0) + 0).toBe(fieldPadding(2) + 2);
  });
});
