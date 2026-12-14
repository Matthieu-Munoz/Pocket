import { colors, motion, pocket, size, space } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor, withOpacity } from "../theme-map";
import { BUTTON_METRICS, buttonLook } from "./button-look";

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

describe("buttonLook on a brand surface (pocket-controls § On a brand surface)", () => {
  it("recolours the text button's label and state layer in pocket.onBrand", () => {
    expect(buttonLook("text", light, false, "onBrand")).toEqual({
      container: null,
      content: pocket.light.onBrand,
      border: null,
      stateLayer: pocket.light.onBrand,
    });
    expect(buttonLook("text", dark, false, "onBrand").content).toBe(
      pocket.dark.onBrand,
    );
  });

  it("dims onBrand when disabled, never the grey that vanishes on the blue", () => {
    expect(buttonLook("text", light, true, "onBrand")).toEqual({
      container: null,
      content: withOpacity(
        pocket.light.onBrand,
        motion.stateLayer.disabledContent,
      ),
      border: null,
      stateLayer: null,
    });
  });

  it("keeps the default look when the tone is default", () => {
    expect(buttonLook("text", light, false, "default")).toEqual(
      buttonLook("text", light, false),
    );
  });
});

describe("buttonLook muted (a pending row's _Ignorer_)", () => {
  it("a text button in onSurfaceVariant, its state layer too", () => {
    expect(buttonLook("text", light, false, "muted")).toEqual({
      container: null,
      content: light.colors.onSurfaceVariant,
      border: null,
      stateLayer: light.colors.onSurfaceVariant,
    });
  });

  it("disabled as any text button; pills ignore it", () => {
    expect(buttonLook("text", light, true, "muted")).toEqual(
      buttonLook("text", light, true),
    );
    expect(buttonLook("tonal", light, false, "muted")).toEqual(
      buttonLook("tonal", light, false),
    );
  });
});

describe("buttonLook error (_Supprimer les données de cet appareil_)", () => {
  it("a text button in the theme's error, its state layer too, in both themes", () => {
    expect(buttonLook("text", light, false, "error")).toEqual({
      container: null,
      content: colors.light.error,
      border: null,
      stateLayer: colors.light.error,
    });
    expect(buttonLook("text", dark, false, "error").content).toBe(
      colors.dark.error,
    );
  });

  it("disabled as any text button; pills ignore it", () => {
    expect(buttonLook("text", light, true, "error")).toEqual(
      buttonLook("text", light, true),
    );
    expect(buttonLook("primary", light, false, "error")).toEqual(
      buttonLook("primary", light, false),
    );
  });
});

describe("BUTTON_METRICS (pocket-controls § Buttons, Sizes: small)", () => {
  it("pads every variant space.4 at the start and end, with or without an icon", () => {
    expect(BUTTON_METRICS.paddingHorizontal).toBe(space[4]);
  });

  it("draws the icon at 20dp, space.2 from the label", () => {
    expect(BUTTON_METRICS.icon).toBe(size.iconDense);
    expect(BUTTON_METRICS.gap).toBe(space[2]);
  });
});
