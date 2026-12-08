import { describe, expect, it } from "vitest";
import { themeFor } from "../theme-map";
import { selectMenuColors } from "./select-field";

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
