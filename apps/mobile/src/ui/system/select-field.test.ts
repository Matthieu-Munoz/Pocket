import { describe, expect, it } from "vitest";
import { themeFor } from "../theme-map";
import { selectMenuColors, selectMenuWidth } from "./select-field";

describe("selectMenuColors (system-components § Menus and selects, Tokens)", () => {
  it("marks the selected item on secondaryContainer with an onSecondaryContainer label and check", () => {
    for (const scheme of ["light", "dark", "highContrastDark"] as const) {
      const theme = themeFor(scheme);
      expect(selectMenuColors(theme)).toEqual({
        textColor: theme.colors.onSurface,
        selectedTextColor: theme.colors.onSecondaryContainer,
        selectedContainerColor: theme.colors.secondaryContainer,
        selectedTrailingContentColor: theme.colors.onSecondaryContainer,
      });
    }
  });
});

describe("selectMenuWidth (system-components § Menus and selects, Width)", () => {
  it("a select's menu is as wide as its field, not its longest item (gate 5c: 210 in a 330 field)", () => {
    expect(selectMenuWidth(330)).toBe(330);
    expect(selectMenuWidth(287.5)).toBe(287.5);
  });

  it("before the field is measured: the menu's own width", () => {
    expect(selectMenuWidth(0)).toBeNull();
  });
});
