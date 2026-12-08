import { describe, expect, it } from "vitest";
import { pressKey } from "./press-key";

describe("pressKey (pocket-controls § Press base: Enter fires once, pressed while held)", () => {
  it("holds the pressed look on Enter down and fires on Enter up", () => {
    const down = pressKey(false, {
      type: "keydown",
      key: "Enter",
      repeat: false,
    });
    expect(down).toEqual({ pressed: true, fire: false, handled: true });
    const up = pressKey(true, { type: "keyup", key: "Enter", repeat: false });
    expect(up).toEqual({ pressed: false, fire: true, handled: true });
  });

  it("swallows key repeat while Enter is held: the action fires once", () => {
    expect(
      pressKey(true, { type: "keydown", key: "Enter", repeat: true }),
    ).toEqual({ pressed: true, fire: false, handled: true });
  });

  it("leaves Space and other keys to the browser (Space already shows :active)", () => {
    expect(
      pressKey(false, { type: "keydown", key: " ", repeat: false }).handled,
    ).toBe(false);
    expect(
      pressKey(false, { type: "keyup", key: "Enter", repeat: false }),
    ).toEqual({ pressed: false, fire: false, handled: false });
  });
});
