import { groups, pocket } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor } from "../theme-map";
import { pocketDepth, toneColors } from "./pocket-shape";

describe("toneColors", () => {
  it("draws the brand pocket in Encre with onBrand content", () => {
    expect(toneColors("brand", themeFor("light"))).toEqual({
      fill: pocket.light.brand,
      content: pocket.light.onBrand,
      contentPencil: pocket.light.brandPencil,
    });
  });

  it("draws an object pocket white with ink content", () => {
    const theme = themeFor("dark");
    expect(toneColors("object", theme)).toEqual({
      fill: pocket.dark.object,
      content: theme.colors.onSurface,
      contentPencil: theme.colors.onSurfaceVariant,
    });
  });

  it("draws a group pocket on the group's strong fill", () => {
    expect(toneColors("menthe", themeFor("light"))).toEqual({
      fill: groups.menthe.light.fill,
      content: groups.menthe.light.onFill,
      contentPencil: groups.menthe.light.onFill,
    });
  });
});

describe("pocketDepth", () => {
  it("makes a square the brand pocket (half-circle bottom)", () => {
    expect(pocketDepth(100, 100)).toBe(50);
  });

  it("keeps a wide card's curve shallow: a third of its height at most", () => {
    expect(pocketDepth(360, 180)).toBe(60);
  });

  it("takes an explicit depth", () => {
    expect(pocketDepth(360, 180, 24)).toBe(24);
  });
});
