import { motion } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor, withOpacity } from "../theme-map";
import { iconButtonTint, plainTooltipLook } from "./icon-button";

describe("iconButtonTint (pocket-controls § Icon buttons, States)", () => {
  const theme = themeFor("light");

  it("draws the icon onSurfaceVariant, or the bar's color when given", () => {
    expect(iconButtonTint(theme, false)).toBe(theme.colors.onSurfaceVariant);
    expect(iconButtonTint(theme, false, theme.colors.onSurface)).toBe(
      theme.colors.onSurface,
    );
  });

  it("draws a disabled icon onSurface at 38 %, whatever its color", () => {
    const disabled = withOpacity(
      theme.colors.onSurface,
      motion.stateLayer.disabledContent,
    );
    expect(iconButtonTint(theme, true)).toBe(disabled);
    expect(iconButtonTint(theme, true, theme.colors.primary)).toBe(disabled);
  });
});

describe("plainTooltipLook (system-components § Tooltips)", () => {
  it("is inverseOnSurface text on inverseSurface, in every scheme", () => {
    for (const scheme of [
      "light",
      "dark",
      "highContrastLight",
      "highContrastDark",
    ] as const) {
      const theme = themeFor(scheme);
      expect(plainTooltipLook(theme)).toEqual({
        container: theme.colors.inverseSurface,
        content: theme.colors.inverseOnSurface,
      });
    }
  });
});
