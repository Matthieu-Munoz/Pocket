import { brandPocket } from "@pocket/shared";
import { corner, groups, pocket } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor } from "../theme-map";
import { pocketDepth, pocketTopRadius, toneColors } from "./pocket-shape";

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

  it("keeps a wide card's curve shallow: a quarter of its height (05-shape § The pocket card)", () => {
    expect(pocketDepth(360, 180)).toBe(45);
    expect(pocketDepth(300, 160)).toBe(40);
  });

  it("takes an explicit depth", () => {
    expect(pocketDepth(360, 180, 24)).toBe(24);
  });
});

describe("pocketTopRadius", () => {
  it("gives a square the brand pocket's corners (≈ 0.14 × width)", () => {
    expect(pocketTopRadius(56, 56)).toBe(brandPocket(56).topRadius);
  });

  it("gives a wide card corner.large", () => {
    expect(pocketTopRadius(360, 180)).toBe(corner.large);
  });

  it("takes an explicit radius", () => {
    expect(pocketTopRadius(56, 56, 4)).toBe(4);
  });
});
