import type { PressBaseToken, PressLook } from "@pocket/shared";
import { cx } from "./cx";

const BASE: Record<PressBaseToken, string> = {
  pressBasePrimary: "press-base-primary",
  pressBaseSecondary: "press-base-secondary",
  pressBaseKey: "press-base-key",
};

/**
 * The classes that draw a press look (globals.css § press): the base, the
 * travel transition, and the pressed position when the look is held down
 * (the kit's _pressed_ state). The live press comes from `:active`.
 * Pass `reducedMotion: false` to pressLook on web: CSS drops the transition
 * under `prefers-reduced-motion` by itself.
 */
export function pressClasses(look: PressLook): string {
  if (look.base === null) return "";
  return cx(
    "press",
    BASE[look.base],
    look.animate && "press-animate",
    look.offset > 0 && "press-down",
  );
}
