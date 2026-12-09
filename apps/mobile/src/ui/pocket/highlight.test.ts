import { NARROW_NBSP, NBSP } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { heroParts, swipeReveal } from "./highlight";

describe("heroParts", () => {
  it("splits the hero amount into euros and the smaller cents with €", () => {
    expect(heroParts(78565)).toEqual({ euros: "785", rest: `,65${NBSP}€` });
  });

  it("keeps the cents when they are zero (a real amount) and groups thousands", () => {
    expect(heroParts(123400)).toEqual({
      euros: `1${NARROW_NBSP}234`,
      rest: `,00${NBSP}€`,
    });
  });

  it("keeps the minus sign with the euros", () => {
    expect(heroParts(-1240).euros).toBe("−12");
  });
});

describe("the hero swipe's reveal (06-motion § Screen arrival)", () => {
  it("reveals left to right as a clip of the full band, never a horizontal scale", () => {
    expect(swipeReveal(0, 80)).toBe(0);
    expect(swipeReveal(0.5, 80)).toBe(40);
    expect(swipeReveal(1, 80)).toBe(80);
    // effects springs don't overshoot; the clip never passes the band anyway.
    expect(swipeReveal(1.02, 80)).toBe(80);
  });
});
