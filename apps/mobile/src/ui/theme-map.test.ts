import { type ColorRole, colors, SCHEMES } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import {
  hostColorOverrides,
  schemeFor,
  toHostColors,
  withOpacity,
} from "./theme-map";

const ROLES = Object.keys(colors.light) as ColorRole[];

describe("schemeFor", () => {
  it("follows the device theme", () => {
    expect(schemeFor({ dark: false, highContrast: false })).toBe("light");
    expect(schemeFor({ dark: true, highContrast: false })).toBe("dark");
  });

  it("switches to the high-contrast map when the system asks for it", () => {
    expect(schemeFor({ dark: false, highContrast: true })).toBe(
      "highContrastLight",
    );
    expect(schemeFor({ dark: true, highContrast: true })).toBe(
      "highContrastDark",
    );
  });
});

describe("toHostColors", () => {
  it.each(SCHEMES)("maps every color role of %s from the tokens", (scheme) => {
    const host = toHostColors(scheme);
    expect(Object.keys(host).sort()).toEqual([...ROLES].sort());
    for (const role of ROLES) expect(host[role]).toBe(colors[scheme][role]);
  });
});

describe("hostColorOverrides", () => {
  it.each(SCHEMES)(
    "hands Expo UI every role it knows in %s (all but shadow, which Compose has no slot for)",
    (scheme) => {
      const overrides = hostColorOverrides(scheme);
      const expected = ROLES.filter((role) => role !== "shadow").sort();
      expect(Object.keys(overrides).sort()).toEqual(expected);
      expect(overrides.primary).toBe(colors[scheme].primary);
      expect(overrides.surfaceContainerHigh).toBe(
        colors[scheme].surfaceContainerHigh,
      );
    },
  );

  it("never passes a seed color", () => {
    expect(hostColorOverrides("light")).not.toHaveProperty("seedColor");
  });
});

describe("withOpacity", () => {
  it("adds the alpha byte to a token color (state layers, scrims)", () => {
    expect(withOpacity("#1A1C1C", 0.1)).toBe("#1A1C1C1A");
    expect(withOpacity("#000000", 0.32)).toBe("#00000052");
    expect(withOpacity("#FFFFFF", 1)).toBe("#FFFFFFFF");
  });
});
