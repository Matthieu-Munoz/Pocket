// The press-down base (rebrand spec § Press-down behavior): which variants sit
// on a base, its color, and the haptic on press-in. `pressLook` from
// `@pocket/shared` decides the state; this maps it onto Android's tokens.
import { type PressLook, type PressVariant, pressLook } from "@pocket/shared";
import type { PocketColors } from "@pocket/tokens";
import type { Haptic } from "./haptic-kinds";

/** The base's color, or null when the object is flat (no base, or disabled). */
export function pressBaseColor(
  look: PressLook,
  pocket: PocketColors,
): string | null {
  return look.base === null ? null : pocket[look.base];
}

/** Whether the variant sits on a base when enabled: its room is kept when disabled too. */
export function hasBase(variant: PressVariant): boolean {
  return (
    pressLook({ variant, pressed: false, disabled: false, reducedMotion: true })
      .base !== null
  );
}

/**
 * The haptic on press-in. Keypad keys tap (`KEYBOARD_TAP`); buttons and the
 * save key have none of their own: their action confirms (`CONFIRM` on save).
 */
export function pressHaptic(variant: PressVariant): Haptic | null {
  return variant === "key" ? "keyboardTap" : null;
}
