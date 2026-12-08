import { colors, motion, pocket } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor, withOpacity } from "../theme-map";
import { buttonLook } from "./button-look";

const light = themeFor("light");
const dark = themeFor("dark");

describe("buttonLook", () => {
  it("draws primary as an Encre pill with a white label", () => {
    expect(buttonLook("primary", light, false)).toEqual({
      container: colors.light.primary,
      content: colors.light.onPrimary,
      border: null,
      stateLayer: colors.light.onPrimary,
    });
  });

  it("draws secondary white with a 1.5dp primary border and a primary label", () => {
    expect(buttonLook("secondary", dark, false)).toEqual({
      container: pocket.dark.field,
      content: colors.dark.primary,
      border: colors.dark.primary,
      stateLayer: colors.dark.primary,
    });
  });

  it("draws tonal on primaryContainer", () => {
    expect(buttonLook("tonal", light, false)).toEqual({
      container: colors.light.primaryContainer,
      content: colors.light.onPrimaryContainer,
      border: null,
      stateLayer: colors.light.onPrimaryContainer,
    });
  });

  it("draws text with no container", () => {
    expect(buttonLook("text", light, false)).toEqual({
      container: null,
      content: colors.light.primary,
      border: null,
      stateLayer: colors.light.primary,
    });
  });

  it("goes flat and grey when disabled: onSurface at 12 % behind 38 % content", () => {
    const disabledContainer = withOpacity(
      colors.light.onSurface,
      motion.stateLayer.disabledContainer,
    );
    const disabledContent = withOpacity(
      colors.light.onSurface,
      motion.stateLayer.disabledContent,
    );
    expect(buttonLook("primary", light, true)).toEqual({
      container: disabledContainer,
      content: disabledContent,
      border: null,
      stateLayer: null,
    });
    expect(buttonLook("secondary", light, true)).toEqual({
      container: null,
      content: disabledContent,
      border: disabledContainer,
      stateLayer: null,
    });
    expect(buttonLook("text", light, true).container).toBeNull();
    expect(buttonLook("text", light, true).content).toBe(disabledContent);
  });
});
