// Which touches a row takes (06-motion-haptics § Touch reactions): a clearly
// sideways one, to the left; anything else is the list's. A release acts on
// where the finger is, never on how fast it went.
import { describe, expect, it } from "vitest";
import { swipeCrossing } from "./detail";
import { actsAt, claimOf, offsetOf, SWIPE_SLOP } from "./swipe-gesture";

/** A finger that went `distance` to the left, `degrees` off the horizontal. */
const at = (degrees: number, distance = 400): [number, number] => {
  const a = (degrees * Math.PI) / 180;
  return [-Math.cos(a) * distance, -Math.sin(a) * distance];
};

describe("claimOf", () => {
  it.each([
    ["300 across, 600 up", [-300, -600]],
    ["45°", [-350, -350]],
    ["30°", at(30)],
    ["60°", at(60)],
    ["30°, downwards", [at(30)[0], -at(30)[1]]],
    ["straight up", [0, -8]],
    ["8 dp up before the slop", [-10, 8]],
    ["to the right", [20, 0]],
  ] as [string, [number, number]][])("the list keeps %s", (_name, [x, y]) => {
    expect(claimOf(x, y)).toBe("scroll");
  });

  it("the row takes a sideways one, past the slop", () => {
    expect(SWIPE_SLOP).toBe(16);
    expect(claimOf(-20, 2)).toBe("row");
    expect(claimOf(-16, 0)).toBe("row");
    expect(claimOf(-16, 8)).toBe("row");
    expect(claimOf(...at(20))).toBe("row");
  });

  it("waits while neither is clear", () => {
    expect(claimOf(-5, 3)).toBe(null);
    expect(claimOf(-15, 0)).toBe(null);
    expect(claimOf(1, 0)).toBe(null);
  });
});

describe("offsetOf", () => {
  it("follows the finger to the left only, never past the width", () => {
    expect(offsetOf(-120, 400)).toBe(-120);
    expect(offsetOf(30, 400)).toBe(0);
    expect(offsetOf(-500, 400)).toBe(-400);
  });
});

describe("actsAt", () => {
  it("is past 40 % of the width", () => {
    expect(actsAt(-161, 400)).toBe(true);
    expect(actsAt(-159, 400)).toBe(false);
    expect(actsAt(300, 400)).toBe(false);
  });

  it("is where the icon grew and the haptic played", () => {
    for (const dx of [-159, -160, -161])
      expect(actsAt(dx, 400)).toBe(swipeCrossing(0, dx, 400) === "activate");
  });

  it("is never true of a row not measured yet", () => {
    expect(actsAt(0, 0)).toBe(false);
    expect(actsAt(-50, 0)).toBe(false);
  });
});
