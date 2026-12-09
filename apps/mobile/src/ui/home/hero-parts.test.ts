import { type } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { fitSize, heroPartsOf } from "./hero-parts";

describe("heroPartsOf", () => {
  it("splits the euros from the cents part at the last comma", () => {
    expect(heroPartsOf("785,65 €")).toEqual({
      euros: "785",
      rest: ",65 €",
    });
    expect(heroPartsOf("−48,00 €")).toEqual({
      euros: "−48",
      rest: ",00 €",
    });
  });

  it("keeps a planned figure without cents whole", () => {
    expect(heroPartsOf("582 €")).toEqual({
      euros: "582 €",
      rest: "",
    });
  });
});

describe("fitSize (pocket-components § Hero amount, shrink-to-fit)", () => {
  const full = type.amount.hero.fontSize;
  const floor = type.amount.hero.minFontSize;

  it("keeps the full size when the figure fits", () => {
    expect(fitSize(200, 272)).toBe(full);
  });

  it("steps down 2sp at a time until it fits", () => {
    // 300 wide at full size, 272 of room: 64 → 58 (300 × 58 ÷ 64 ≈ 271.9).
    expect(fitSize(300, 272)).toBe(58);
  });

  it("stops at the floor", () => {
    expect(fitSize(1000, 272)).toBe(floor);
  });

  it("keeps the full size before anything is measured", () => {
    expect(fitSize(0, 272)).toBe(full);
  });
});
