import { pressLook } from "@pocket/shared";
import { pocket } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { hasBase, pressBaseColor, pressHaptic } from "./press";

const at = { pressed: false, disabled: false, reducedMotion: false };

describe("pressBaseColor", () => {
  it("paints the primary base in Encre T20 (light)", () => {
    const look = pressLook({ ...at, variant: "primary" });
    expect(pressBaseColor(look, pocket.light)).toBe(
      pocket.light.pressBasePrimary,
    );
  });

  it("paints the secondary and key bases with their own tokens", () => {
    expect(
      pressBaseColor(pressLook({ ...at, variant: "secondary" }), pocket.dark),
    ).toBe(pocket.dark.pressBaseSecondary);
    expect(
      pressBaseColor(pressLook({ ...at, variant: "key" }), pocket.light),
    ).toBe(pocket.light.pressBaseKey);
  });

  it("draws no base for a disabled button or a tonal one", () => {
    expect(
      pressBaseColor(
        pressLook({ ...at, variant: "primary", disabled: true }),
        pocket.light,
      ),
    ).toBeNull();
    expect(
      pressBaseColor(pressLook({ ...at, variant: "tonal" }), pocket.light),
    ).toBeNull();
  });
});

describe("hasBase", () => {
  it("reserves the base's room for based variants, even disabled (no layout jump)", () => {
    expect(hasBase("primary")).toBe(true);
    expect(hasBase("secondary")).toBe(true);
    expect(hasBase("add")).toBe(true);
    expect(hasBase("key")).toBe(true);
    expect(hasBase("keySave")).toBe(true);
    expect(hasBase("tonal")).toBe(false);
    expect(hasBase("text")).toBe(false);
  });
});

describe("pressHaptic", () => {
  it("gives VIRTUAL_KEY on press-in to buttons with a base and the Add button (06-motion-haptics § Haptics)", () => {
    expect(pressHaptic("primary")).toBe("virtualKey");
    expect(pressHaptic("secondary")).toBe("virtualKey");
    expect(pressHaptic("add")).toBe("virtualKey");
  });

  it("taps KEYBOARD_TAP on keypad keys, the save key included", () => {
    expect(pressHaptic("key")).toBe("keyboardTap");
    expect(pressHaptic("keySave")).toBe("keyboardTap");
  });

  it("gives no press-in haptic to tonal and text buttons (no base)", () => {
    expect(pressHaptic("tonal")).toBeNull();
    expect(pressHaptic("text")).toBeNull();
  });
});
