// The press-down base (rebrand spec § Press-down behavior): which variants sit
// on a base, its color, and the haptic on press-in. `pressLook` from
// `@pocket/shared` decides the state; this maps it onto Android's tokens.
import { type PressLook, type PressVariant, pressLook } from "@pocket/shared";
import { type PocketColors, size } from "@pocket/tokens";
import type { Haptic } from "./haptic-kinds";

/** Keep the highlighter at the seam's original height as the face presses. */
export function addContact(travel: number, reduced: boolean) {
  "worklet";
  if (reduced || travel <= 0) return { lift: 0, turn: 0 };
  return { lift: -travel, turn: (12 * travel) / size.pressDepth };
}

/** The base's color, or null when the object is flat (no base, or disabled). */
export function pressBaseColor(
  look: PressLook,
  pocket: PocketColors,
): string | null {
  return look.base === null ? null : pocket[look.base];
}

/**
 * The look of a key held down by the app, not a finger (the save key while
 * saving: it stays down on its base, add.md § Interactions).
 */
export function pressedLook(i: {
  variant: PressVariant;
  pressed: boolean;
  held: boolean;
  disabled: boolean;
  reducedMotion: boolean;
}): PressLook {
  return pressLook({
    variant: i.variant,
    pressed: i.pressed || i.held,
    disabled: i.disabled,
    reducedMotion: i.reducedMotion,
  });
}

/** Whether the variant sits on a base when enabled: its room is kept when disabled too. */
export function hasBase(variant: PressVariant): boolean {
  return (
    pressLook({ variant, pressed: false, disabled: false, reducedMotion: true })
      .base !== null
  );
}

/**
 * The haptic on press-in (06-motion-haptics § Haptics): `VIRTUAL_KEY` for
 * the buttons with a base and the Add button, `KEYBOARD_TAP` for keypad keys
 * and the save key. Tonal and text buttons have none. The action's own
 * haptic (`CONFIRM`, `REJECT`) comes when it completes.
 */
export function pressHaptic(variant: PressVariant): Haptic | null {
  switch (variant) {
    case "primary":
    case "secondary":
    case "add":
      return "virtualKey";
    case "key":
    case "keySave":
      return "keyboardTap";
    case "tonal":
    case "text":
      return null;
  }
}
