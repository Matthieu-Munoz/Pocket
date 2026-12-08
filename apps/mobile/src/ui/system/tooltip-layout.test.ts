import { size, space } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { plainTooltipWidth, tooltipShift } from "./tooltip-layout";

describe("plainTooltipWidth (system-components § Tooltips, Tokens)", () => {
  it("is the label plus space.2 each side", () => {
    expect(plainTooltipWidth(40)).toBe(40 + 2 * space[2]);
  });

  it("stops at size.tooltipPlainMaxWidth, where the label wraps", () => {
    expect(plainTooltipWidth(400)).toBe(size.tooltipPlainMaxWidth);
  });
});

describe("tooltipShift (the tooltip stays on screen)", () => {
  const window = 411;

  it("leaves a tooltip centred on its control when it fits", () => {
    expect(
      tooltipShift({
        anchorX: 100,
        anchorWidth: 48,
        tipWidth: 60,
        windowWidth: window,
      }),
    ).toBe(0);
  });

  it("moves a tooltip that would leave the start edge back to space.2 from it", () => {
    // Add button at 16dp, 56dp wide: a 140dp tip centred on it starts at −26.
    const shift = tooltipShift({
      anchorX: 16,
      anchorWidth: 56,
      tipWidth: 140,
      windowWidth: window,
    });
    expect(16 + (56 - 140) / 2 + shift).toBe(space[2]);
  });

  it("moves a tooltip that would leave the end edge back to space.2 from it", () => {
    const shift = tooltipShift({
      anchorX: 363,
      anchorWidth: 48,
      tipWidth: 120,
      windowWidth: window,
    });
    expect(363 + (48 - 120) / 2 + shift + 120).toBe(window - space[2]);
  });
});
