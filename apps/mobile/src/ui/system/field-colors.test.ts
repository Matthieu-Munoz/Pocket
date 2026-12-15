import { fieldLook } from "@pocket/shared";
import { colors, motion, pocket, space, type } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor, withOpacity } from "../theme-map";
import {
  amountKeyboard,
  FIELD_INPUT_PADDING,
  fieldColors,
  fieldPadding,
  inputTextStyle,
  notesMaxHeight,
  selectionColor,
  showPlaceholder,
  TEXT_SELECTION_ALPHA,
} from "./field-colors";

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

describe("showPlaceholder (pocket-controls § Text field family)", () => {
  it("shows the hint only while a labelled field is empty and focused", () => {
    expect(showPlaceholder({ focused: true, empty: true, search: false })).toBe(
      true,
    );
    expect(
      showPlaceholder({ focused: false, empty: true, search: false }),
    ).toBe(false);
    expect(
      showPlaceholder({ focused: true, empty: false, search: false }),
    ).toBe(false);
  });

  it("shows it at rest too where the field asks for it (S9)", () => {
    const s = { search: false, atRest: true };
    expect(showPlaceholder({ ...s, focused: false, empty: true })).toBe(true);
    expect(showPlaceholder({ ...s, focused: false, empty: false })).toBe(false);
  });

  it("always shows it in the search pill, which has no visible label", () => {
    expect(showPlaceholder({ focused: false, empty: true, search: true })).toBe(
      true,
    );
  });
});

describe("notesMaxHeight (Notes: grows to 4 lines then scrolls)", () => {
  it("is 4 lines of bodyLarge plus the input's padding", () => {
    expect(notesMaxHeight(1)).toBe(
      4 * type.bodyLarge.lineHeight + 2 * FIELD_INPUT_PADDING,
    );
    expect(FIELD_INPUT_PADDING).toBe(space[3]);
  });

  it("grows with the font scale", () => {
    expect(notesMaxHeight(2)).toBe(
      8 * type.bodyLarge.lineHeight + 2 * FIELD_INPUT_PADDING,
    );
  });
});

// Android draws a multi-line input's typed text at the font's own line
// spacing but its placeholder at the style's line height, and sizes the
// input for the text: at 200 % _Ajouter une description_ wrapped onto a
// second line whose descenders were cut ('descriqtion'). A multi-line input
// leaves the line height out so both draw alike.
describe("inputTextStyle", () => {
  const body = {
    fontFamily: "PocketText-Regular" as const,
    fontSize: 16,
    lineHeight: 24,
    letterSpacing: 0.5,
  };

  it("keeps the role's style on a one-line input", () => {
    expect(inputTextStyle(body, false)).toEqual(body);
  });

  it("leaves the line height out of a multi-line input", () => {
    const style = inputTextStyle(body, true);
    expect(style.lineHeight).toBeUndefined();
    expect(style.fontSize).toBe(16);
    expect(style.fontFamily).toBe("PocketText-Regular");
  });
});

describe("amountKeyboard (Amount: numeric keyboard with decimal comma)", () => {
  it("asks Android for a signed decimal keyboard when negatives are allowed", () => {
    expect(amountKeyboard(true)).toBe("numeric");
  });

  it("asks for the decimal pad otherwise", () => {
    expect(amountKeyboard(false)).toBe("decimal-pad");
  });
});

describe("selectionColor (selected text visible in every scheme)", () => {
  it("is primary at Compose's selection alpha, never the focus halo", () => {
    for (const scheme of [
      "light",
      "dark",
      "highContrastLight",
      "highContrastDark",
    ] as const) {
      const theme = themeFor(scheme);
      expect(selectionColor(theme)).toBe(
        withOpacity(theme.colors.primary, TEXT_SELECTION_ALPHA),
      );
      expect(selectionColor(theme)).not.toBe(
        withOpacity(theme.pocket.focusHalo, 1),
      );
    }
  });
});
