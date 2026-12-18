// Every chart mark the web draws as a CSS pattern (08-data-viz § Hatches,
// findings ledger RC7): one module builds each `repeating-linear-gradient`
// from the named hatches in @pocket/tokens, so no screen writes an angle,
// a line or a period by hand. objects.css draws the same hatches from their
// CSS variables (`--hatch-<name>-angle`, `-line`, `-period`).
import { hatch } from "@pocket/tokens";
import type { CSSProperties } from "react";

export type HatchName = keyof typeof hatch;

export const HATCH_NAMES = Object.keys(hatch) as readonly HatchName[];

/** The Pocket colour names a hatch is drawn in, as CSS colours. */
const INK: Record<(typeof hatch)[HatchName]["color"], string> = {
  over: "var(--color-over)",
  pencilHatch: "var(--color-pencil-hatch)",
  ink: "var(--color-on-surface)",
  onBrand: "var(--color-on-brand)",
  pencilLine: "var(--color-pencil-line)",
};

/** A hatch as a `background-image`: a line every period, rising left to right. */
export function hatchImage(name: HatchName): string {
  const { angle, line, period, color, opacity } = hatch[name];
  const ink =
    opacity === 1
      ? INK[color]
      : `color-mix(in srgb, ${INK[color]} ${Math.round(opacity * 100)}%, transparent)`;
  return `repeating-linear-gradient(${angle}deg, ${ink} 0 ${line}px, transparent ${line}px ${period}px)`;
}

/** The same, for a `style` prop. */
export function hatchStyle(name: HatchName): CSSProperties {
  return { backgroundImage: hatchImage(name) };
}

/**
 * _Épargné_'s bands in Rapports (08-data-viz § Series colors): 4px of the
 * accent and 2px of the page, straight across its bar (never diagonal, which
 * is a hatch); `top` for a vertical bar, `right` for a horizontal one.
 */
export function bands(direction: "top" | "right"): string {
  return `repeating-linear-gradient(to ${direction}, transparent 0 4px, var(--color-surface) 4px 6px)`;
}
